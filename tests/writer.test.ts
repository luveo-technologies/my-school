import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import type { Course, GenerationRun, OutlineItem, Scene } from '../types/index.ts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const zustand = pathToFileURL(path.join(root, 'node_modules/zustand/esm/index.mjs')).href;
const library = `import { create } from '${zustand}'; export const useLibrary = create()((set, get) => ({ courses: [], patchScene: async (courseId, scene) => { const course = get().courses.find((c) => c.id === courseId); if (!course) return; set((s) => ({ courses: s.courses.map((c) => c.id === courseId ? { ...c, scenes: c.scenes.map((x) => x.id === scene.id ? scene : x) } : c) })); } }));`;
const mocks = new Map([
  ['sonner', `export const toast = () => {};`],
  ['@/lib/content/kinds', `export const isGame = () => false;`],
  ['@/lib/content/make', `export const materialOf = () => ''; export const PAGE_OF = {}; export const usedIn = () => [];`],
  ['@/lib/i18n', `export const say = (s) => s;`],
  ['@/lib/ai/web', `export const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\\./, ''); } catch { return ''; } };`],
  ['@/lib/ai/wiki', `export const searchWords = (s) => s;`],
  ['@/lib/api', `export const makePage = (...args) => globalThis.__makePage(...args); export const planChat = (...args) => globalThis.__planChat(...args); export const streamOutline = (...args) => globalThis.__streamOutline(...args); export const webSearch = async () => ({});`],
  ['@/lib/tutor/plan-chat', `export const applyChange = (items) => items;`],
  ['@/lib/tutor/outline', `export const cleanTitle = (s) => s;`],
  ['@/lib/storage/db', `export const newId = (p) => p + '-id'; export const db = globalThis.__db;`],
  ['./settings', `import { create } from '${zustand}'; export const useSettings = create()(() => ({ locale: 'en', pace: 'standard', roles: [] }));`],
]);

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './library' || specifier === '../stores/library.ts') return { url: 'mock:library', shortCircuit: true };
    if (mocks.has(specifier)) return { url: `mock:${encodeURIComponent(specifier)}`, shortCircuit: true };
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url === 'mock:library') return { format: 'module', source: library, shortCircuit: true };
    if (url.startsWith('mock:')) {
      const key = decodeURIComponent(url.slice(5));
      return { format: 'module', source: mocks.get(key), shortCircuit: true };
    }
    return next(url, context);
  },
});

type MockOutlineEvents = {
  start: (info: { title: string; topic: 'other'; engine: 'built-in' | 'model'; warning?: string; notes?: string; sources?: { title: string; url: string }[]; asked?: string }) => void;
  item: (item: OutlineItem) => void;
  all: (items: OutlineItem[], info?: { notes?: string; sources?: { title: string; url: string }[]; asked?: string }) => void;
};
const testGlobal = globalThis as unknown as {
  __db: unknown;
  __makePage: (input: { item: { id: string } }) => Promise<{ scene: Scene }>;
  __planChat: (input: { web?: string; asked?: string; onSources: (sources: { title: string; url: string }[]) => void; onWeb: (web: string, asked: string) => void }) => Promise<{ say: string; add: never[]; change: never[]; remove: never[]; move: never[] }>;
  __streamOutline: (ask: { sources: string }, on: MockOutlineEvents) => Promise<void>;
};
testGlobal.__db = {
  runs: { toArray: async () => [], update: async () => {}, put: async () => {} },
  materials: { bulkGet: async () => [] },
};
const { useLibrary } = await import('../stores/library.ts');
const { writePages, useRun } = await import('../stores/run.ts');
const scene = (id: string, status: Scene['status'] = 'pending'): Scene => ({ id, title: id, points: [], status, topic: 'other', actions: [] });
const course = (scenes: Scene[]): Course => ({ id: 'c', title: 'Photosynthesis', prompt: 'photosynthesis', topic: 'other', locale: 'en', pace: 'standard', roles: [], folderId: null, source: 'generated', engine: 'built-in', createdAt: 1, updatedAt: 1, scenes });

test('page writers are sequential across whole-course and single-page calls', async () => {
  useLibrary.setState({ courses: [course([scene('s1'), scene('s2'), scene('s3')])] });
  useRun.setState({ busy: [], live: {} });
  let active = 0;
  let maxActive = 0;
  const order: string[] = [];
  testGlobal.__makePage = async (input) => {
    active++;
    maxActive = Math.max(maxActive, active);
    order.push(`start:${input.item.id}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
    active--;
    order.push(`end:${input.item.id}`);
    return { scene: scene(input.item.id, 'ready') };
  };
  await Promise.all([writePages('c', 's1'), writePages('c', 's2'), writePages('c', 's3')]);
  assert.equal(maxActive, 1);
  assert.deepEqual(order, ['start:s1', 'end:s1', 'start:s2', 'end:s2', 'start:s3', 'end:s3']);
  const count = order.length;
  await writePages('c', 's1');
  assert.equal(order.length, count, 'a ready page was generated again');

  useLibrary.setState({ courses: [course([scene('s4'), scene('s5')])] });
  order.length = 0;
  active = 0;
  maxActive = 0;
  testGlobal.__makePage = async (input) => {
    active++;
    maxActive = Math.max(maxActive, active);
    order.push(`start:${input.item.id}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
    active--;
    if (input.item.id === 's4') {
      order.push('fail:s4');
      throw new Error('expected test failure');
    }
    order.push(`end:${input.item.id}`);
    return { scene: scene(input.item.id, 'ready') };
  };
  await Promise.all([writePages('c'), writePages('c', 's5')]);
  assert.equal(maxActive, 1);
  assert.deepEqual(order, ['start:s4', 'fail:s4', 'start:s5', 'end:s5']);
  assert.equal(useLibrary.getState().courses[0].scenes[0].status, 'failed');
  assert.equal(useLibrary.getState().courses[0].scenes[1].status, 'ready');
  assert.deepEqual(Object.keys(useRun.getState().live), []);
  assert.deepEqual(useRun.getState().busy, []);
});

test('plan chat keeps explicit search notes, query and old citations in the run', async () => {
  const oldSource = { title: 'Old source', url: 'https://old.example/facts' };
  const newSource = { title: 'New source', url: 'https://new.example/facts' };
  const run: GenerationRun = {
    id: 'g-chat', prompt: 'Photosynthesis', locale: 'en', pace: 'standard', interactive: false, roles: [], materialIds: [], outline: [],
    step: 'outline', sources: [oldSource], notes: 'old notes', web: { notes: 'old notes', sources: [oldSource], asked: 'old query' }, courseId: null, createdAt: 1,
  };
  useRun.setState({ run, title: 'Photosynthesis', topic: 'other', engine: 'model', talking: false, searching: false });
  testGlobal.__planChat = async (input) => {
    assert.equal(input.web, 'old notes');
    assert.equal(input.asked, 'old query');
    input.onSources([newSource]);
    input.onWeb('new notes', 'new query');
    return { say: 'Done.', add: [], change: [], remove: [], move: [] };
  };
  await useRun.getState().talk('Find the latest facts');
  const saved = useRun.getState().run!;
  assert.equal(saved.notes, 'new notes');
  assert.equal(saved.web?.notes, 'new notes');
  assert.equal(saved.web?.asked, 'new query');
  assert.deepEqual(saved.web?.sources, [oldSource, newSource]);
  assert.deepEqual(saved.chat?.at(-1)?.sources, [newSource]);
});

test('an AI outline keeps the explicit search query and citations', async () => {
  const oldSource = { title: 'Old source', url: 'https://old.example/facts' };
  const newSource = { title: 'New source', url: 'https://new.example/facts' };
  const run: GenerationRun = { id: 'g-outline', prompt: 'Photosynthesis', locale: 'en', pace: 'standard', interactive: false, roles: [], materialIds: [], outline: [], step: 'outline', sources: [oldSource], notes: 'old notes', web: { notes: 'old notes', sources: [oldSource], asked: 'old query' }, courseId: null, createdAt: 1 };
  useRun.setState({ run, title: 'Photosynthesis', topic: 'other', engine: 'model', planning: false, searching: false });
  testGlobal.__streamOutline = async (ask, on) => {
    assert.equal(ask.sources, 'old notes');
    on.start({ title: 'Photosynthesis', topic: 'other', engine: 'model' });
    on.all([{ id: 'p1', title: 'Facts', type: 'slide', points: ['new.example: Photosynthesis is a process.'] }], { notes: 'new notes', sources: [newSource], asked: 'new query' });
  };
  await useRun.getState().plan();
  const saved = useRun.getState().run!;
  assert.equal(saved.notes, 'old notes\nnew notes');
  assert.equal(saved.web?.asked, 'new query');
  assert.deepEqual(saved.web?.sources, [oldSource, newSource]);
});

test('a built-in outline fallback merges search notes and keeps used citations', async () => {
  const oldSource = { title: 'Old source', url: 'https://old.example/facts' };
  const newSource = { title: 'New source', url: 'https://new.example/facts' };
  const run: GenerationRun = { id: 'g-fallback', prompt: 'Photosynthesis', locale: 'en', pace: 'standard', interactive: false, roles: [], materialIds: [], outline: [], step: 'outline', sources: [oldSource], notes: 'old notes', web: { notes: 'old notes', sources: [oldSource], asked: 'old query' }, courseId: null, createdAt: 1 };
  useRun.setState({ run, title: 'Photosynthesis', topic: 'other', engine: 'model', planning: false, searching: false });
  testGlobal.__streamOutline = async (_ask, on) => {
    on.start({ title: 'Photosynthesis', topic: 'other', engine: 'built-in', notes: 'new notes', sources: [newSource], asked: 'new query' });
    on.item({ id: 'p1', title: 'Facts', type: 'slide', points: ['new.example: Photosynthesis is a process.'] });
  };
  await useRun.getState().plan();
  const saved = useRun.getState().run!;
  assert.equal(saved.notes, 'new notes\nold notes');
  assert.equal(saved.web?.asked, 'new query');
  assert.deepEqual(saved.sources, [newSource]);
  assert.deepEqual(saved.web?.sources, [newSource]);
});
