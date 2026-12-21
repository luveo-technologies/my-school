import type { ReviewItem } from '../types/index.ts';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { test } from 'node:test';

// The app imports with "@/..." and without file endings. Teach Node to do the same.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes('node_modules')) return next(specifier, context);
    const base = specifier.startsWith('@/') ? path.join(root, specifier.slice(2)) : specifier.startsWith('.') && context.parentURL?.startsWith('file:') ? path.join(path.dirname(fileURLToPath(context.parentURL)), specifier) : null;
    if (base && !existsSync(base)) for (const end of ['.ts', '.tsx', '/index.ts']) if (existsSync(base + end)) return next(pathToFileURL(base + end).href, context);
    return next(base ? pathToFileURL(base).href : specifier, context);
  },
});
const { memory, memoryKind } = await import('../lib/server/memory.ts');
const { groupReview } = await import('../stores/learning.ts');

const folder = await mkdtemp(path.join(tmpdir(), 'my-school-'));
test.after(() => rm(folder, { recursive: true, force: true }));

test('without MY_SCHOOL_DATA nothing leaves the browser', () => {
  delete process.env.MY_SCHOOL_DATA;
  assert.equal(memoryKind(), null);
  assert.equal(memory(), null);
});
test('the folder keeps the newest version of each thing', async () => {
  process.env.MY_SCHOOL_DATA = folder;
  const m = memory()!;
  await m.write([{ key: 'courses/a', at: 10, deleted: false, row: { id: 'a', title: 'New' } }]);
  await m.write([{ key: 'courses/a', at: 5, deleted: false, row: { id: 'a', title: 'Old' } }]);
  assert.deepEqual(await m.read(['courses/a', 'courses/none']), [{ key: 'courses/a', at: 10, deleted: false, row: { id: 'a', title: 'New' } }]);
});
test('a reader asks only for what changed, and hears about deleted things', async () => {
  const m = memory()!;
  const { rev, store } = await m.changes(0);
  await m.write([{ key: 'courses/a', at: 20, deleted: true }, { key: 'review/r-1', at: 21, deleted: false, row: { id: 'r-1' } }]);
  const now = await m.changes(rev);
  assert.equal(now.store, store);
  assert.deepEqual(now.changes, [{ key: 'courses/a', at: 20, deleted: true }, { key: 'review/r-1', at: 21, deleted: false }]);
  assert.deepEqual(await readdir(path.join(folder, 'courses')), []);
});
test('a name cannot reach a file outside the folder', async () => {
  await memory()!.write([{ key: 'files/../../out', at: 1, deleted: false, row: { id: 'x' } }]);
  assert.equal(existsSync(path.join(folder, '..', 'out.json')), false);
  assert.deepEqual(await readdir(path.join(folder, 'files')), ['..%2F..%2Fout.json']);
});
test('many writes at the same time are all kept', async () => {
  const m = memory()!;
  await Promise.all(Array.from({ length: 30 }, (_, i) => m.write([{ key: `pocket/p${i}`, at: i + 1, deleted: false, row: { id: `p${i}` } }])));
  assert.equal((await m.changes(0)).changes.filter((c) => c.key.startsWith('pocket/')).length, 30);
});
test('practice lists only what is wrong and not learned yet, the fullest group first', () => {
  const item = (id: string, more: Partial<ReviewItem>): ReviewItem => ({ id, topic: 'other', question: id, wrong: 1, right: 0, at: 1, due: 1, studentCode: null, ...more });
  const groups = groupReview([item('a', { topic: 'graphs' }), item('b', { lessonId: 'v', lesson: 'Volcanoes' }), item('c', { lessonId: 'v', lesson: 'Volcanoes' }), item('d', { topic: 'graphs', learnedAt: 5 }), item('e', { topic: 'formulae', due: 900 })], 100);
  assert.deepEqual(groups.map((g) => [g.key, g.items.length, g.due.length]), [['lesson:v', 2, 2], ['graphs', 1, 1], ['formulae', 1, 0]]);
});
test('with no mistakes there is nothing to practise', () => assert.deepEqual(groupReview([]), []));
