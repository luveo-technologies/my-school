import type { RawModel } from '../lib/ai/model-list.ts';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { test } from 'node:test';
import { z } from 'zod';

// The app imports with "@/..." and without file endings. Teach Node to do the same.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true };
    if (context.parentURL?.includes('node_modules')) return next(specifier, context);
    const base = specifier.startsWith('@/') ? path.join(root, specifier.slice(2)) : specifier.startsWith('.') && context.parentURL?.startsWith('file:') ? path.join(path.dirname(fileURLToPath(context.parentURL)), specifier) : null;
    if (base && !existsSync(base)) for (const end of ['.ts', '.tsx', '/index.ts']) if (existsSync(base + end)) return next(pathToFileURL(base + end).href, context);
    return next(base ? pathToFileURL(base).href : specifier, context);
  },
});
process.env.ALLOW_LOCAL_MODELS = '1';
for (const name of ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'OPENAI_API_KEY', 'OPENAI_BASE_URL', 'INFERWAY_API_KEY', 'MY_SCHOOL_MODEL']) delete process.env[name];
const { modelsFor } = await import('../lib/ai/model-list.ts');
const { askJson, askText, mediaModel, streamText, textModel } = await import('../lib/ai/providers.ts');
const { INFERWAY_BUSY_MESSAGE, inferwayBusy, noteInferwayFailure, noteInferwaySuccess, resetInferwayHealth } = await import('../lib/ai/inferway-health.ts');
const ids = (kind: 'text' | 'image' | 'tts' | 'stt', raw: RawModel[], gemini = false) => modelsFor(kind, raw, gemini).map((m) => m.id);

test('Inferway: price after the discount, unfiltered models last', () => {
  const raw = [
    { id: 'aa/first-uncensored', supports_chat_completions: true, pricing: { input: '0.10', output: '0.50' } },
    { id: 'openai/gpt-6-luna', supports_chat_completions: true, pricing: { input: '0.10', output: '0.50' }, effective_pricing: { input: '0.04', output: '0.20' } },
    { id: 'x/no-chat', supports_chat_completions: false },
  ];
  assert.deepEqual(modelsFor('text', raw), [{ id: 'openai/gpt-6-luna', price: [0.04, 0.2] }, { id: 'aa/first-uncensored', price: [0.1, 0.5] }]);
});
test('OpenAI: each kind of work gets its own models', () => {
  const raw = ['gpt-6-luna', 'gpt-image-2.6-flare', 'gpt-transcribe', 'whisper-1', 'gpt-4o-mini-tts', 'text-embedding-3-small', 'omni-moderation-latest', 'gpt-realtime', 'sora-2', 'gpt-6-luna'].map((id) => ({ id }));
  assert.deepEqual(ids('text', raw), ['gpt-6-luna']);
  assert.deepEqual(ids('image', raw), ['gpt-image-2.6-flare']);
  assert.deepEqual(ids('tts', raw), ['gpt-4o-mini-tts']);
  assert.deepEqual(ids('stt', raw), ['gpt-transcribe', 'whisper-1']);
});
test('Gemini: names lose "models/", and speech is written down by the text models', () => {
  const can = { supportedActions: ['generateContent'] };
  const raw = [{ name: 'models/gemini-flash-lite-latest', ...can }, { name: 'models/gemini-3.8-flash-lite-tts', ...can }, { name: 'models/gemini-3.1-flash-image', ...can }, { name: 'models/gemini-embedding-001', supportedActions: ['embedContent'] }];
  assert.deepEqual(ids('text', raw, true), ['gemini-flash-lite-latest']);
  assert.deepEqual(ids('stt', raw, true), ['gemini-flash-lite-latest']);
  assert.deepEqual(ids('tts', raw, true), ['gemini-3.8-flash-lite-tts']);
  assert.deepEqual(ids('image', raw, true), ['gemini-3.1-flash-image']);
});
test('A service with unknown names still shows its models', () => assert.deepEqual(ids('tts', [{ id: 'kokoro' }]), ['kokoro']));

const mine = { provider: 'inferway' as const, key: 'inferway_live_x', baseUrl: 'https://other.example/v1', model: '' };
test('Inferway is for text only, and an address left from another provider is not used', () => {
  assert.equal(textModel(mine)?.baseUrl, 'https://api.inferway.ai/v1');
  assert.equal(textModel(mine, 'z-ai/glm-5.4')?.model, 'z-ai/glm-5.4');
  assert.equal(mediaModel(mine, 'image'), null);
  process.env.INFERWAY_API_KEY = 'a';
  process.env.OPENAI_API_KEY = 'b';
  assert.equal(textModel(undefined)?.provider, 'inferway');
  assert.equal(mediaModel(undefined, 'image')?.provider, 'openai');
  delete process.env.INFERWAY_API_KEY;
  delete process.env.OPENAI_API_KEY;
});

test('The built-in Inferway model cannot be changed by environment or job settings', () => {
  const oldKey = process.env.INFERWAY_API_KEY;
  const oldModel = process.env.MY_SCHOOL_MODEL;
  process.env.INFERWAY_API_KEY = 'site-key';
  process.env.MY_SCHOOL_MODEL = 'another/model';
  try {
    assert.equal(textModel(undefined)?.model, 'qwen/qwen4-35b-a3b-uncensored');
    assert.equal(textModel(undefined, 'another/model')?.model, 'qwen/qwen4-35b-a3b-uncensored');
    assert.equal(textModel(mine, 'another/model')?.model, 'another/model', 'a personal Inferway key keeps its choice');
  } finally {
    if (oldKey === undefined) delete process.env.INFERWAY_API_KEY; else process.env.INFERWAY_API_KEY = oldKey;
    if (oldModel === undefined) delete process.env.MY_SCHOOL_MODEL; else process.env.MY_SCHOOL_MODEL = oldModel;
  }
});

/** Answers like the service would, and keeps what was sent. */
async function ask(answers: [number, string][], json = false) {
  const sent: { url: string; key: string | null; body: Record<string, unknown> }[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sent.push({ url: String(url), key: new Headers(init?.headers).get('authorization'), body: JSON.parse(String(init?.body)) });
    const [status, text] = answers[Math.min(sent.length, answers.length) - 1];
    return new Response(text, { status });
  };
  try {
    return { sent, text: await askText(textModel(mine)!, { system: 's', prompt: 'p', json }).catch((e: Error) => `! ${e.message}`) };
  } finally {
    globalThis.fetch = real;
  }
}
const stream = (...parts: unknown[]) => `: waiting\n\n${parts.map((p) => `data: ${JSON.stringify(p)}\n\n`).join('')}data: [DONE]\n\n`;
const says = (content: string) => ({ choices: [{ delta: { content } }] });

test('Inferway: the request and the answer', async () => {
  const { sent, text } = await ask([[200, stream(says('Hel'), { choices: [] }, says('lo'))]], true);
  assert.equal(text, 'Hello');
  assert.equal(sent[0].url, 'https://api.inferway.ai/v1/chat/completions');
  assert.equal(sent[0].key, 'Bearer inferway_live_x');
  assert.equal(sent[0].body.model, 'openai/gpt-6-luna');
  assert.ok(sent[0].body.max_tokens && sent[0].body.response_format);
});
test('Inferway bulk JSON uses the answer, not its reasoning', async () => {
  const body = JSON.stringify({ choices: [{ message: { role: 'assistant', reasoning_content: 'private plan', content: 'Hello', finish_reason: 'stop' } }] });
  const { sent, text } = await ask([[200, body]], true);
  assert.equal(text, 'Hello');
  assert.equal(sent[0].body.stream, true, 'low-level streaming keeps its streaming request');
});
test('Structured Inferway generation uses bulk content and ignores reasoning', async () => {
  const real = globalThis.fetch;
  let sent: Record<string, unknown> = {};
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({ choices: [{ message: { reasoning_content: 'not the answer', content: '{"title":"Photosynthesis"}' } }] }), { status: 200 });
  };
  try {
    const config = textModel({ ...mine, model: 'qwen/qwen4-35b-a3b-uncensored' })!;
    const answer = await askJson(config, z.object({ title: z.string() }), { system: 's', prompt: 'p' });
    assert.deepEqual(answer, { title: 'Photosynthesis' });
    assert.equal(sent.stream, false);
    assert.equal(sent.max_tokens, 16_384);
  } finally {
    globalThis.fetch = real;
  }
});
test('A bulk answer is accepted even when streaming was requested', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: 'Bulk answer' } }] }), { status: 200 });
  try {
    let text = '';
    for await (const piece of streamText(textModel(mine)!, { system: 's', prompt: 'p' })) text += piece;
    assert.equal(text, 'Bulk answer');
  } finally {
    globalThis.fetch = real;
  }
});
test('Reasoning and empty provider chunks are not answer text but keep the connection alive', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response(': waiting\n\ndata: {"choices":[{"delta":{"reasoning_content":"thinking"}}]}\n\ndata: {"choices":[{}]}\n\ndata: {"choices":[{"delta":{"content":"Done"}}]}\n\ndata: [DONE]\n\n');
  try {
    let text = '';
    for await (const piece of streamText(textModel(mine)!, { system: 's', prompt: 'p' })) text += piece;
    assert.equal(text, 'Done');
  } finally {
    globalThis.fetch = real;
  }
});
test('Reasoning and empty activity reset silence even when the whole answer takes longer', async () => {
  const real = globalThis.fetch;
  const encoder = new TextEncoder();
  globalThis.fetch = async () => new Response(new ReadableStream({
    async start(controller) {
      const send = async (text: string, delay = 0) => {
        if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
        controller.enqueue(encoder.encode(text));
      };
      await send('data: {"choices":[{"delta":{"reasoning_content":"thinking"}}]}\n\n');
      await send('data: {"choices":[{}]}\n\n', 30);
      await send('data: {"choices":[{"delta":{"content":"Done"}}]}\n\n', 30);
      await send('data: [DONE]\n\n', 30);
      controller.close();
    },
  }));
  try {
    let text = '';
    for await (const piece of streamText(textModel(mine)!, { system: 's', prompt: 'p', silenceMs: 50, timeoutMs: 500 })) text += piece;
    assert.equal(text, 'Done');
  } finally {
    globalThis.fetch = real;
  }
});
test('The final SSE line is read without a trailing newline', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response('data: {"choices":[{"delta":{"content":"Last piece"}}]}');
  try {
    let text = '';
    for await (const piece of streamText(textModel(mine)!, { system: 's', prompt: 'p' })) text += piece;
    assert.equal(text, 'Last piece');
  } finally {
    globalThis.fetch = real;
  }
});
test('A compact structured request can decline a second attempt', async () => {
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({ choices: [{ message: { content: 'not JSON' } }] }), { status: 200 });
  };
  try {
    const config = textModel({ ...mine, model: 'qwen/qwen4-35b-a3b-uncensored' })!;
    await assert.rejects(askJson(config, z.object({ title: z.string() }), { system: 's', prompt: 'p', retry: false }), /right shape/);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = real;
  }
});
test('Inferway capacity failures start a cooldown and a success clears it', async () => {
  resetInferwayHealth();
  try {
    noteInferwayFailure(new Error('The AI service took too long. Try again.'));
    assert.equal(inferwayBusy(), true);
    let calls = 0;
    const real = globalThis.fetch;
    globalThis.fetch = async () => { calls++; return new Response(''); };
    try {
      await assert.rejects(async () => {
        for await (const _ of streamText(textModel({ ...mine, model: 'qwen/qwen4-35b-a3b-uncensored' })!, { system: 's', prompt: 'p' })) void _;
      }, new RegExp(INFERWAY_BUSY_MESSAGE));
      assert.equal(calls, 0, 'the cooldown does not make another provider request');
    } finally {
      globalThis.fetch = real;
    }
    noteInferwaySuccess();
    assert.equal(inferwayBusy(), false);
  } finally {
    resetInferwayHealth();
  }
});
test('A request can set its own output limit', async () => {
  const sent: Record<string, unknown>[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)) as Record<string, unknown>);
    return new Response(stream(says('ok')), { status: 200 });
  }) as typeof fetch;
  try {
    let text = '';
    for await (const piece of streamText(textModel(mine)!, { system: 's', prompt: 'p', maxTokens: 1234 })) text += piece;
    assert.equal(text, 'ok');
    assert.equal(sent[0].max_tokens, 1234);
  } finally {
    globalThis.fetch = real;
  }
});
test('A silent provider is stopped by the request silence limit', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = ((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
  })) as typeof fetch;
  try {
    await assert.rejects(async () => {
      for await (const _ of streamText(textModel(mine)!, { system: 's', prompt: 'p', silenceMs: 20, timeoutMs: 1000 })) void _;
    }, /took too long/);
  } finally {
    globalThis.fetch = real;
  }
});
test('A model that refuses the JSON switch is asked again without it', async () => {
  const { sent, text } = await ask([[400, '{"error":{"message":"response_format is not supported"}}'], [200, stream(says('{}'))]], true);
  assert.equal(text, '{}');
  assert.equal(sent.length, 2);
  assert.ok(!('response_format' in sent[1].body));
  assert.equal(sent[1].body.max_tokens, 8192, 'the retry keeps the output bound');
});
test('A failed JSON-format fallback reports the actual provider error', async () => {
  const { sent, text } = await ask([[400, '{"error":{"message":"response_format is not supported"}}'], [429, '{"error":{"type":"rate_limited"}}']], true);
  assert.equal(sent.length, 2);
  assert.match(text, /reached its limit/);
});
test('Errors are said in plain words', async () => {
  const cases: [number, string, RegExp][] = [
    [401, '{"error":{"type":"authentication_error"}}', /did not accept this key/],
    [402, '{"error":{"type":"payment_required"}}', /no credit left/],
    [403, '<!DOCTYPE html><title>Attention Required!</title>', /blocked this server, not your key/],
    [403, '{"error":{"code":"content_policy_violation"}}', /refused this text/],
    [429, '{"error":{"type":"rate_limited"}}', /reached its limit/],
    [503, '{"error":{"code":"model_unavailable"}}', /has a problem right now/],
    [200, stream(says('Half'), { error: { code: 'upstream_unavailable' } }), /stopped in the middle/],
  ];
  for (const [status, body, words] of cases) assert.match((await ask([[status, body]])).text, words);
});
