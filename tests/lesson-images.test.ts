import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { test } from 'node:test';
import type { Scene } from '../types/index.ts';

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

const { checkPicture } = await import('../lib/api.ts');
const { pictureOf } = await import('../lib/content/svg.ts');

test('every generated subject picture is fetched from the web with its source', async () => {
  const svg = pictureOf("<svg viewBox='0 0 400 400'><rect width='400' height='400'/></svg>")!;
  const image = (id: string, alt: string) => ({ id, type: 'image' as const, src: svg, alt, x: 56, y: 100, w: 400, h: 300 });
  const scene: Scene = {
    id: 'microbiology', title: 'Microbiology', points: [], status: 'ready', topic: 'other', actions: [],
    content: { type: 'slide', background: 'paper', elements: [image('cell', 'A bacterial cell'), image('bacteria', 'A colony of bacteria')] },
  };
  const queries: string[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), '/api/web-image');
    const body = JSON.parse(String(init?.body)) as { query: string };
    queries.push(body.query);
    const n = queries.length;
    return new Response(JSON.stringify({
      src: `data:image/png;base64,${n === 1 ? 'QQ==' : 'Qg=='}`,
      alt: n === 1 ? 'A real bacterial cell photograph' : 'A real bacteria photograph',
      source: { title: `Source ${n}`, url: `https://science.example/${n}` },
      via: 'Tavily',
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const result = await checkPicture(scene, {} as never);
    assert.equal(queries.length, 2);
    assert.ok(queries.every((query) => query.includes('Microbiology')));
    const elements = result.content?.type === 'slide' ? result.content.elements : [];
    assert.deepEqual(elements.map((e) => e.type === 'image' ? e.src : ''), ['data:image/png;base64,QQ==', 'data:image/png;base64,Qg==']);
    assert.deepEqual(elements.map((e) => e.type === 'image' ? e.source?.url : ''), ['https://science.example/1', 'https://science.example/2']);
  } finally {
    globalThis.fetch = real;
  }
});
