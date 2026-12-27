import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { test } from 'node:test';

process.env.ALLOW_LOCAL_MODELS = '1';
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

const { POST } = await import('../app/api/outline/route.ts');

const plan = [
  { title: 'What is microbiology?', type: 'slide', points: ['Microbiology studies microorganisms.'] },
  { title: 'Bacterial cells', type: 'slide', points: ['Bacteria have cells without a nucleus.'] },
  { title: 'How cells reproduce', type: 'slide', points: ['Bacteria reproduce by binary fission.'] },
];

test('the outline route lets the AI make repeated, different web searches', async () => {
  const real = globalThis.fetch;
  let modelCalls = 0;
  let searchCalls = 0;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes('model.example')) {
      modelCalls++;
      const content = modelCalls === 1
        ? JSON.stringify({ tool: 'web_search', query: 'microbiology bacteria' })
        : modelCalls === 2
          ? JSON.stringify({ tool: 'web_search', query: 'microbiology cell structure' })
          : plan.map((item) => JSON.stringify(item)).join('\n');
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    }
    if (url.includes('api.tavily.com')) {
      searchCalls++;
      const query = new URL(url).searchParams.get('query') ?? '';
      // Tavily uses a POST body, so the query is read from the request below when needed.
      void query;
      return new Response(JSON.stringify({ results: [{
        title: `Microbiology source ${searchCalls}`,
        url: `https://science.example/${searchCalls}`,
        content: 'Microbiology studies bacteria and microorganisms. Bacterial cells have a cell wall and a cell membrane. This explanation describes cell structure, how microbes live, and how they reproduce in different environments.',
      }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  try {
    const response = await POST(new Request('http://lesson.test/api/outline', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Teach microbiology', pace: 'standard', locale: 'en', interactive: false,
        material: '', sources: '', seed: 4,
        ai: { provider: 'openai', key: 'test', baseUrl: 'https://model.example/v1', model: 'test-model' },
        searchAi: { provider: 'openai', key: 'test', baseUrl: '', model: '' },
      }),
    }));
    assert.equal(response.status, 200);
    const events = (await response.text()).trim().split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>);
    assert.equal(modelCalls, 3, 'two searches must be followed by a plan');
    assert.equal(searchCalls, 2);
    const all = events.find((event) => event.type === 'all');
    assert.ok(all, 'the model plan should be returned');
    assert.match(String(all.notes), /Microbiology source 1/);
    assert.match(String(all.notes), /Microbiology source 2/);
    assert.deepEqual((all.sources as { url: string }[]).map((source) => source.url), ['https://science.example/1', 'https://science.example/2']);
  } finally {
    globalThis.fetch = real;
  }
});
