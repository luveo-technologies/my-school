import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { test } from 'node:test';
import type { Course, Scene } from '../types/index.ts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes('node_modules')) return next(specifier, context);
    const base = specifier.startsWith('@/') ? path.join(root, specifier.slice(2)) : specifier.startsWith('.') && context.parentURL?.startsWith('file:') ? path.join(path.dirname(fileURLToPath(context.parentURL)), specifier) : null;
    if (base && !existsSync(base)) for (const end of ['.ts', '.tsx', '/index.ts']) if (existsSync(base + end)) return next(pathToFileURL(base + end).href, context);
    return next(base ? pathToFileURL(base).href : specifier, context);
  },
});

const { builtInOutline, cleanTitle } = await import('../lib/tutor/outline.ts');
const { tidyLessonPrompt } = await import('../lib/tutor/cleanup.ts');
const { minutesIn } = await import('../lib/tutor/plan.ts');
const { findArticle, searchWords } = await import('../lib/ai/wiki.ts');
const { articleFrom, notesFrom } = await import('../lib/ai/web.ts');
const { faultsIn, fromPoints } = await import('../lib/content/deck.ts');
const { displayScenes } = await import('../lib/content/reveal.ts');
const { parseChatProtocol } = await import('../lib/ai/chat-protocol.ts');
const { questionPause, playbackPause } = await import('../lib/content/pauses.ts');
const { SLIDE_RULES, SLIDE_COMPACT_RULES, PLAN_WEB_TOOL_RULES, CHAT_TOOL_RULES } = await import('../lib/ai/prompts.ts');
const { slideAnswer } = await import('../lib/ai/schemas.ts');

test('the photosynthesis typo and extra-page wish clean to one topic', () => {
  for (const prompt of ['Photosyntheis inclduign simulations and stuff', 'Photosynthesis inclduign simulations and stuff', 'Teach me, photosynthesis in 10 mins', 'A lesson on photosynthesis', 'a short lesson about photosynthesis']) {
    assert.equal(cleanTitle(prompt), 'Photosynthesis', prompt);
    assert.equal(searchWords(prompt).toLowerCase(), 'photosynthesis', prompt);
  }
});

test('durations and optional activity words never become part of a lesson title', () => {
  assert.equal(cleanTitle('What is photosynthesis in 1HR?'), 'What is photosynthesis');
  assert.equal(cleanTitle('Photosynthesis in 1HR? with a quiz'), 'Photosynthesis');
  assert.equal(tidyLessonPrompt('What is photosynthesis in 1HR?'), 'What is photosynthesis?');
  assert.equal(tidyLessonPrompt('Photosynthesis in 1HR? with a quiz'), 'Photosynthesis');
  assert.equal(tidyLessonPrompt('Photosynthesis with a quiz, a game, a simulation, a project and a summary'), 'Photosynthesis');
  assert.equal(minutesIn('Photosynthesis in 1HR?'), 60);
  assert.equal(minutesIn('Photosynthesis in 2 hours'), 120);
  assert.equal(minutesIn('Photosynthesis in 30m'), 30);
  assert.equal(minutesIn('Photosynthesis in 10 mins'), 10);
});

test('a related word in an unrelated modelling paper does not make it a lesson source', () => {
  const relevant = {
    title: 'Explore biology through simulations',
    url: 'https://khanacademy.org/photosynthesis',
    text: 'Photosynthesis is how plants use light to make food. Photosynthesis happens in the leaves of the plant.',
  };
  const unrelated = {
    title: 'Addressing the limitations of double exponential models',
    url: 'https://journal.example/double-exponential',
    text: 'Our study provides evidence that the mechanistic model is suitable for fitting J-I curves and estimating photosynthetic parameters. This is a powerful tool for studying light harvesting properties and photoinhibition.',
  };
  const found = notesFrom([relevant, unrelated], 'Tavily', 'Photosyntheis inclduign simulations and stuff');
  assert.deepEqual(found.sources.map((s) => s.url), [relevant.url]);
  const article = articleFrom(found.notes, 'Photosynthesis');
  assert.ok(article);
  assert.match(article.text, /Explore biology/);
  assert.ok(!article.text.includes('double exponential'));
  const plan = builtInOutline({ prompt: 'Photosyntheis inclduign simulations and stuff', web: found.notes, pace: 'standard', interactive: true, material: '', seed: 4 });
  assert.equal(plan.title, 'Photosynthesis');
  assert.ok(!JSON.stringify(plan).includes('double exponential'));
});

test('Wikipedia does not fall back to an unrelated article', async () => {
  const originalFetch = globalThis.fetch;
  const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200, headers: { 'content-type': 'application/json' } });
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.searchParams.get('list') === 'search') return json({ query: { search: [{ title: 'Double exponential models' }] } });
    if (url.searchParams.get('prop')?.includes('extracts')) return json({ query: { pages: [{ title: 'Double exponential models', fullurl: 'https://en.wikipedia.org/wiki/Double_exponential_models', extract: 'Our study provides evidence that the mechanistic model is suitable for fitting J-I curves and estimating photosynthetic parameters. '.repeat(30) }] } });
    throw new Error(`Unexpected Wikipedia request: ${url}`);
  };
  try {
    assert.equal(await findArticle('Photosynthesis'), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('long fallback text stays inside a concise slide layout', () => {
  const points = Array.from({ length: 6 }, (_, i) => `Photosynthesis point ${i + 1} is a complete sentence with enough detail to explain an important idea to a Grade 9 student in a clear and useful way.`);
  const content = fromPoints({ title: 'A very long web heading that should not become an unreadable slide title', points, page: 2 });
  assert.ok(content.elements.find((e) => e.id === 'title')?.type === 'text');
  assert.ok((content.elements.find((e) => e.id === 'title') as { text: string }).text.length <= 64);
  for (const e of content.elements) {
    assert.ok(e.x >= 0 && e.y >= 0 && e.x + e.w <= 1000 && e.y + e.h <= 563, e.id);
    if (e.type === 'card' && e.text) assert.ok(e.text.length <= 125, `${e.id}: ${e.text.length}`);
  }
  assert.ok(!faultsIn(content.elements).some((fault) => fault.includes('edge')));
});

test('chat tools are explicit and bounded', () => {
  const tagged = parseChatProtocol('[[teacher]] Let us check. [[tool:web_search]] {"query":"current volcano facts"} [[teacher]] Here is what I found.');
  assert.deepEqual(tagged.filter((event) => event.type === 'search'), [{ type: 'search', query: 'current volcano facts' }]);
  assert.deepEqual(parseChatProtocol('{"tool":"web_search","query":"Kandy weather"}'), [{ type: 'search', query: 'Kandy weather' }]);
  // Gemini-style JSON replies: bilingual lines and a bare whiteboard action.
  const bilingual = parseChatProtocol('[[{"sinhala": "පැල ආහාර හදාගන්න", "english": "Plants need sunlight, water, and carbon dioxide to make food."}]]');
  assert.deepEqual(bilingual.filter((event) => event.type === 'text').map((event) => event.text), ['Plants need sunlight, water, and carbon dioxide to make food.', 'පැල ආහාර හදාගන්න']);
  assert.deepEqual(parseChatProtocol('[{"action": "open"}]'), [{ type: 'action', action: { type: 'WHITEBOARD_OPEN', clear: false } }]);
  assert.deepEqual(parseChatProtocol('[[tool:whiteboard]] {"action":"draw","clear":true,"draw":[{"kind":"circle","x":200,"y":200,"r":40,"tone":"amber"}]}'), [{ type: 'action', action: { type: 'WHITEBOARD_DRAW', clear: true, shapes: [{ kind: 'circle', x: 200, y: 200, r: 40, tone: 'amber' }] } }]);
  assert.deepEqual(parseChatProtocol('[[tool:web_search]] {"query":""}'), []);
  assert.deepEqual(parseChatProtocol('[[tool:whiteboard]] {"action":"open"}'), [{ type: 'action', action: { type: 'WHITEBOARD_OPEN', clear: false } }]);
  assert.deepEqual(parseChatProtocol('[[tool:whiteboard]] {"action":"remove"}'), [{ type: 'action', action: { type: 'WHITEBOARD_REMOVE', clear: true } }]);
  assert.deepEqual(parseChatProtocol('[[tool:whiteboard]] {"action":"continue"}'), [{ type: 'action', action: { type: 'CONTINUE' } }]);
  const drawn = parseChatProtocol('[[tool:whiteboard]] {"action":"draw","write":["Light + water"]}');
  assert.equal(drawn[0]?.type, 'action');
  assert.equal(drawn[0]?.type === 'action' && drawn[0].action.type, 'WHITEBOARD_DRAW');
});

test('only pages up to the current pending page are revealed', () => {
  const scene = (id: string, status: Scene['status']): Scene => ({ id, title: id, points: [], status, topic: 'other', actions: [] });
  const scenes = [scene('one', 'ready'), scene('two', 'ready'), scene('three', 'pending'), scene('four', 'pending')];
  assert.deepEqual(displayScenes(scenes).map((s) => s.id), ['one', 'two', 'three']);
  assert.deepEqual(displayScenes([scene('one', 'ready'), scene('two', 'ready')]).map((s) => s.id), ['one', 'two']);
  assert.deepEqual(displayScenes([scene('one', 'ready'), scene('new', 'pending'), scene('two', 'ready')]).map((s) => s.id), ['one', 'new', 'two']);
});

test('whiteboard choices survive replay, and a removed drawing stays removed', async () => {
  const { stageAt, usePlayer } = await import('../stores/player.ts');
  const { useLibrary } = await import('../stores/library.ts');
  const shape = { kind: 'text', x: 10, y: 10, text: 'old drawing', size: 20, tone: 'ink' } as const;
  const scene: Scene = {
    id: 'board-scene', title: 'Board', points: [], status: 'ready', topic: 'other',
    content: { type: 'slide', background: 'paper', elements: [] },
    actions: [
      { id: 'draw', type: 'WHITEBOARD_DRAW', clear: true, shapes: [shape] },
      { id: 'speak', type: 'SPEAK', role: 'teacher', text: 'Continue talking.' },
    ],
  };
  const pinned = { spotlight: null, laser: null, shapes: [], boardOpen: false, boardPinned: true, freshFrom: 0 };
  const replayed = stageAt(scene, 2, pinned);
  assert.equal(replayed.boardOpen, false, 'an older draw reopened the board');
  assert.deepEqual(replayed.shapes, [], 'an older draw restored the old shapes');
  assert.equal(replayed.boardPinned, true);
  assert.equal(stageAt(scene, 1, pinned).shapes.length, 1, 'the current draw still works');

  const course: Course = { id: 'board-course', title: 'Board course', prompt: '', topic: 'other', locale: 'en', pace: 'guided', roles: [], scenes: [scene], folderId: null, source: 'generated', engine: 'built-in', createdAt: 0, updatedAt: 0 };
  useLibrary.setState({ courses: [course], ready: true });
  try {
    usePlayer.getState().open(course);
    usePlayer.getState().toggleBoard();
    assert.equal(usePlayer.getState().shapes.length, 1);
    usePlayer.getState().removeBoard();
    assert.equal(usePlayer.getState().shapes.length, 0);
    usePlayer.getState().toggleBoard();
    assert.equal(usePlayer.getState().boardOpen, true);
    assert.equal(usePlayer.getState().shapes.length, 0, 'reopening restored a removed drawing');
  } finally {
    usePlayer.getState().leave();
    useLibrary.setState({ courses: [] });
  }
});

test('student questions get a real thinking pause in new and older lessons', () => {
  assert.equal(questionPause(900), 6000);
  assert.equal(questionPause(undefined), 6000);
  assert.equal(questionPause(6000), 6000);
  assert.equal(questionPause(20000), 12000);
  assert.equal(playbackPause(900, 'question'), 6000);
  assert.equal(playbackPause(900, 'thought'), 900);
  const parsed = slideAnswer.safeParse({
    parts: [{ kind: 'card', title: 'Cells', text: 'Cells are the basic unit of life.', say: 'A cell is like a small city.' }],
    asks: [{ after: 1, who: 'curious', text: 'Why?', answer: 'Because it needs energy.', pause: 6000 }],
  });
  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.asks[0]?.pause, 6000);
});

test('lesson prompts require explanatory teaching, varied visuals, and fresh web searches', () => {
  assert.match(SLIDE_RULES, /cause-and-effect/);
  assert.match(SLIDE_RULES, /concrete example/);
  assert.match(SLIDE_RULES, /never repeat a generic card grid/);
  assert.match(SLIDE_RULES, /microbiology/);
  assert.match(SLIDE_COMPACT_RULES, /pause 6000/);
  assert.doesNotMatch(SLIDE_COMPACT_RULES, /pause may be 900/);
  assert.match(PLAN_WEB_TOOL_RULES, /another different focused search/);
  assert.match(CHAT_TOOL_RULES, /request another different focused search/);
});
