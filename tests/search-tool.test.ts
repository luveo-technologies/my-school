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

const { modelScene } = await import('../lib/ai/page.ts');

const svg = "<svg viewBox='0 0 400 400'><rect width='400' height='400' fill='#fff'/><circle cx='200' cy='200' r='100'/><text x='200' y='200'>Cell</text></svg>";

const { webRequestFrom, requestedWebSearch, MAX_SEARCHES } = await import('../lib/ai/search.ts');

test('the model can call search_web with its own query and criteria, used as written', () => {
  assert.equal(webRequestFrom({ tool: 'search_web', query: 'bacteria cell structure' }), 'bacteria cell structure');
  assert.equal(
    webRequestFrom({ tool: 'search_web', query: 'bacteria  cell  wall', criteria: 'a definition and one example' }),
    'bacteria cell wall (a definition and one example)',
  );
  assert.equal(requestedWebSearch('{"tool":"search_web","query":"microbiology basics"}'), 'microbiology basics');
  assert.equal(webRequestFrom({ tool: 'web_search', query: 'x' }), null, 'a single character query is rejected');
});

test('the model may search several times, up to a safety cap', () => {
  assert.ok(MAX_SEARCHES >= 6);
});
