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

const { planInParts } = await import('../lib/ai/outline-parts.ts');

const pagesList = [
  { title: 'What is photosynthesis', type: 'slide' },
  { title: 'Chloroplasts', type: 'slide' },
  { title: 'Light reactions', type: 'slide' },
  { title: 'Quiz on the light reactions', type: 'quiz' },
];

test('a lesson is planned in small parts: title, page list, then the contents in two halves', async () => {
  const prompts: string[] = [];
  const plan = await planInParts({
    request: 'Teach me photosynthesis',
    pages: 4,
    kinds: 'slide|quiz|project',
    search: async () => '',
    call: async (prompt) => {
      prompts.push(prompt);
      if (prompt.includes('short title')) return '{"title":"Photosynthesis"}';
      if (prompt.includes('Plan pages')) return pagesList.map((p) => JSON.stringify(p)).join('\n');
      const titles = [...prompt.matchAll(/^\d+\. (.+?) \(/gm)].map((m) => m[1]);
      return titles.map((title) => JSON.stringify({ title, points: [`About ${title}.`, 'A second point.'] })).join('\n');
    },
  });
  assert.equal(plan.title, 'Photosynthesis');
  assert.equal(plan.pages.length, 4);
  assert.equal(plan.pages[2].points[0], 'About Light reactions.');
  assert.equal(prompts.length, 4, 'one title call, one page-list call, two content calls');
  const contentCalls = prompts.filter((p) => p.includes('Write the contents'));
  assert.equal(contentCalls.length, 2);
  for (const call of contentCalls) assert.equal([...call.matchAll(/^\d+\. /gm)].length, 2, 'each content call has half the pages');
});

test('the model may ask for one search while planning, and the notes reach the next call', async () => {
  let searched = '';
  const prompts: string[] = [];
  let formats = 0;
  const plan = await planInParts({
    request: 'Teach me photosynthesis',
    pages: 4,
    kinds: 'slide|quiz|project',
    search: async (query) => { searched = query; return '== Plants · example.org ==\nPlants use light.'; },
    call: async (prompt) => {
      prompts.push(prompt);
      if (prompt.includes('short title')) return '{"title":"Photosynthesis"}';
      if (prompt.includes('Plan pages')) {
        formats++;
        if (formats === 1) return '{"tool":"search_web","query":"photosynthesis steps","criteria":"light and sugar"}';
        return pagesList.map((p) => JSON.stringify(p)).join('\n');
      }
      return '';
    },
  });
  assert.equal(searched, 'photosynthesis steps (light and sugar)');
  assert.equal(formats, 2);
  assert.ok(prompts.filter((p) => p.includes('Plan pages'))[1].includes('Plants use light.'));
  assert.equal(plan.pages.length, 4);
});

test('a long lesson asks for its page list in chunks of four pages', async () => {
  const prompts: string[] = [];
  const eight = Array.from({ length: 8 }, (_, i) => ({ title: `Page ${i + 1}`, type: 'slide' }));
  const plan = await planInParts({
    request: 'Teach me the whole cell',
    pages: 8,
    kinds: 'slide|quiz|project',
    search: async () => '',
    call: async (prompt) => {
      prompts.push(prompt);
      if (prompt.includes('short title')) return '{"title":"The cell"}';
      if (prompt.includes('Plan pages 1 to 4')) return eight.slice(0, 4).map((p) => JSON.stringify(p)).join('\n');
      if (prompt.includes('Plan pages 5 to 8')) return eight.slice(4).map((p) => JSON.stringify(p)).join('\n');
      return [...prompt.matchAll(/^\d+\. (.+?) \(/gm)].map((m) => JSON.stringify({ title: m[1], points: ['One.', 'Two.'] })).join('\n');
    },
  });
  assert.equal(plan.pages.length, 8);
  assert.equal(prompts.filter((p) => p.includes('Plan pages')).length, 2);
  assert.ok(prompts.some((p) => p.includes('Plan pages 5 to 8') && p.includes('do not repeat them: Page 1; Page 2')));
});
