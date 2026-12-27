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
const answer = {
  title: 'Bacterial cells',
  lead: 'Bacteria are microscopic organisms.',
  layout: 'split',
  ground: 'paper',
  open: 'Let us look at bacteria.',
  parts: [
    { kind: 'picture', svg, alt: 'A bacterial cell', say: 'The cell wall gives the bacterium its shape and protects it.' },
    { kind: 'picture', svg, alt: 'A colony of bacteria', say: 'A colony is a group of cells that reproduce and grow together.' },
    { kind: 'card', title: 'Cell wall', text: 'A protective outer layer.', say: 'This layer is a barrier, not the whole cell.' },
    { kind: 'card', title: 'Binary fission', text: 'One cell splits into two.', say: 'Binary fission makes two daughter cells from one parent cell.' },
  ],
  extras: [],
  board: [],
  asks: [{ after: 1, who: 'curious', text: 'Why does it divide?', answer: 'Because it needs to reproduce.', pause: 900 }],
};

test('the generated microbiology slide keeps pictures, teaching narration, and a long question pause', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (input) => {
    assert.match(String(input), /model\.example/);
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const scene = await modelScene({ provider: 'openai', key: 'test', baseUrl: 'https://model.example/v1', model: 'test-model' }, {
      item: { id: 'micro', title: 'Bacterial cells', type: 'slide', points: ['Bacteria are microscopic organisms.'] },
      topic: 'other', courseTitle: 'Microbiology', locale: 'en', pace: 'standard', seed: 1,
      material: 'Microbiology studies bacteria and their cells.', earlier: [],
    });
    assert.equal(scene.content?.type, 'slide');
    if (scene.content?.type !== 'slide') return;
    const pictures = scene.content.elements.filter((element) => element.type === 'image');
    assert.equal(pictures.length, 2, 'both generated picture parts must reach the slide');
    assert.notEqual(pictures[0]?.id, pictures[1]?.id);
    const pause = scene.actions.find((action) => action.type === 'PAUSE');
    assert.ok(pause && pause.type === 'PAUSE');
    assert.equal(pause.ms, 6000, 'an old 900 ms model value is raised to six seconds');
    const spoken = scene.actions.flatMap((action) => (action.type === 'SPEAK' && action.role === 'teacher' ? [action.text] : []));
    assert.ok(spoken.includes('The cell wall gives the bacterium its shape and protects it.'));
    assert.ok(spoken.includes('Binary fission makes two daughter cells from one parent cell.'));
  } finally {
    globalThis.fetch = real;
  }
});
