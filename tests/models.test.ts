import type { RawModel } from '../lib/ai/model-list.ts';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { test } from 'node:test';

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
const { askText, mediaModel, textModel } = await import('../lib/ai/providers.ts');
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
test('A model that refuses the JSON switch is asked again without it', async () => {
  const { sent, text } = await ask([[400, '{"error":{"message":"response_format is not supported"}}'], [200, stream(says('{}'))]], true);
  assert.equal(text, '{}');
  assert.equal(sent.length, 2);
  assert.ok(!('response_format' in sent[1].body));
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
