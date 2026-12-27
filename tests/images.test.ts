import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { test } from 'node:test';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes('node_modules')) return next(specifier, context);
    const base = specifier.startsWith('@/') ? path.join(root, specifier.slice(2)) : specifier.startsWith('.') && context.parentURL?.startsWith('file:') ? path.join(path.dirname(fileURLToPath(context.parentURL)), specifier) : null;
    if (base && !existsSync(base)) for (const end of ['.ts', '.tsx', '/index.ts']) if (existsSync(base + end)) return next(pathToFileURL(base + end).href, context);
    return next(base ? pathToFileURL(base).href : specifier, context);
  },
});
const { firecrawlImagesFrom, isRasterBytes, searchImages, tavilyImagesFrom } = await import('../lib/ai/images.ts');

test('Tavily query and source-page images keep their attribution', () => {
  const found = tavilyImagesFrom({
    images: [{ url: 'https://img.example.com/volcano.png', description: 'A volcano diagram' }, 'javascript:alert(1)'],
    results: [{ title: 'Volcano lesson', url: 'https://school.example.com/volcano', images: ['https://img.example.com/crater.jpg'] }],
  }, 'volcano');
  assert.equal(found.length, 2);
  assert.equal(found[0].description, 'A volcano diagram');
  assert.equal(found[1].url, 'https://school.example.com/volcano');
  assert.equal(found[1].title, 'Volcano lesson');
});

test('Firecrawl image results use the image file and source page separately', () => {
  const found = firecrawlImagesFrom({ data: { images: [{ title: 'Crater', imageUrl: 'https://img.example.com/crater.webp', url: 'https://school.example.com/crater', imageWidth: 640, imageHeight: 480 }] } }, 'crater');
  assert.deepEqual(found[0], { imageUrl: 'https://img.example.com/crater.webp', url: 'https://school.example.com/crater', title: 'Crater', width: 640, height: 480, via: 'Firecrawl' });
});

test('A raster content type is not trusted without the matching file signature', () => {
  assert.equal(isRasterBytes('image/png', new TextEncoder().encode('<html>not an image</html>')), false);
  assert.equal(isRasterBytes('image/png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), true);
  assert.equal(isRasterBytes('image/webp', new TextEncoder().encode('RIFFxxxxWEBP')), true);
});

test('Image search asks both providers together and removes duplicate files', async () => {
  const real = globalThis.fetch;
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    calls.push({ url, body });
    const tavily = url.includes('tavily');
    return new Response(JSON.stringify(tavily ? {
      images: ['https://img.example.com/same.png'],
      results: [{ title: 'Source', url: 'https://school.example.com/source', images: ['https://img.example.com/tavily.png'] }],
    } : { data: { images: [
      { title: 'Duplicate', imageUrl: 'https://img.example.com/same.png', url: 'https://school.example.com/duplicate' },
      { title: 'Firecrawl', imageUrl: 'https://img.example.com/firecrawl.png', url: 'https://school.example.com/firecrawl' },
    ] } }), { status: 200 });
  }) as typeof fetch;
  try {
    const found = await searchImages('volcano', 'test-key');
    assert.equal(calls.length, 2);
    assert.equal(calls.find((call) => call.url.includes('tavily'))?.body.include_images, true);
    assert.deepEqual(calls.find((call) => call.url.includes('firecrawl'))?.body.sources, [{ type: 'images' }]);
    assert.deepEqual(found?.images.map((image) => image.imageUrl), ['https://img.example.com/same.png', 'https://img.example.com/tavily.png', 'https://img.example.com/firecrawl.png']);
    assert.equal(found?.via, 'Tavily + Firecrawl');
  } finally { globalThis.fetch = real; }
});
