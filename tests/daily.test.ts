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
    if (context.parentURL?.includes('node_modules')) return next(specifier, context);
    const base = specifier.startsWith('@/') ? path.join(root, specifier.slice(2)) : specifier.startsWith('.') && context.parentURL?.startsWith('file:') ? path.join(path.dirname(fileURLToPath(context.parentURL)), specifier) : null;
    if (base && !existsSync(base)) for (const end of ['.ts', '.tsx', '/index.ts']) if (existsSync(base + end)) return next(pathToFileURL(base + end).href, context);
    return next(base ? pathToFileURL(base).href : specifier, context);
  },
});
const { chaptersOf } = await import('../lib/books/chapters.ts');
const { fromOldFont, scriptOf } = await import('../lib/books/sinhala.ts');
const { after, dateKey, streakOf, unitsOf } = await import('../lib/quests/days.ts');
const { builtInLevel, weakLevel } = await import('../lib/quests/daily.ts');
const { blueprint, gradeOf, insight, resultOf, tried } = await import('../lib/papers/format.ts');
const { fillPart, keyOf, weakShare } = await import('../lib/papers/build.ts');
import type { Book, Day, Paper, PaperPart, PaperSitting, Subject } from '../types/index.ts';

const BLOOD = `Blood is a liquid tissue that carries oxygen to every cell of the body. The heart is a muscular organ that pumps blood through the blood vessels. Arteries are blood vessels that carry blood away from the heart. Veins are blood vessels that carry blood towards the heart. Capillaries are very thin blood vessels that join arteries and veins. Plasma is the yellow liquid part of blood that carries food and waste. Platelets are small cell pieces that help blood to clot after a cut. Red blood cells contain haemoglobin, which carries oxygen from the lungs. White blood cells protect the body from germs. The left ventricle has the thickest wall because it pumps blood to the whole body. The right ventricle pumps blood to the lungs. The human heart has four chambers with valves between them. The valves stop blood from flowing backwards. The pulse is the wave that you feel in an artery when the heart beats. Haemoglobin is a red protein that holds iron.`;
const PLANT = `Photosynthesis is the process that plants use to make food from light. Chlorophyll is the green substance that takes in light energy. Stomata are small holes in the leaf that let gases in and out. Glucose is a sugar that the plant makes in its leaves. Starch is the form in which many plants store food. Xylem is the tissue that carries water from the roots to the leaves. Phloem is the tissue that carries food to all parts of the plant. Plants give out oxygen during photosynthesis. Carbon dioxide enters the leaf through the stomata. The leaf is flat because it must catch much light. Roots take in water and minerals from the soil. Plants use oxygen all day and all night for respiration.`;
const day = (id: string, done: boolean): Day => ({ id, createdAt: 0, updatedAt: 0, levels: [{ id: `${id}-1`, ...(done ? { doneAt: 1 } : {}) } as Day['levels'][number]] });
const subject = { id: 's1', kind: 'science', name: 'Science', standard: 'ol', grade: 9, topics: [], at: 0, step: 0 } as unknown as Subject;

test('a book is cut into the chapters of its bookmarks, or of its headings', () => {
  // A line that stands on many pages is the header of the book, so every page here is different.
  const [a, b, c] = [0, 1, 2].map((n) => BLOOD.split('. ').filter((_, i) => i % 3 === n).join('.\n'));
  const { chapters } = chaptersOf([a, b, PLANT, 'Plants need water every day.', c], [{ title: 'Blood', page: 0 }, { title: 'Plants', page: 2 }, { title: 'The heart', page: 4 }]);
  assert.deepEqual(chapters.map((c) => c.title), ['Blood', 'Plants', 'The heart']);
  assert.ok(chapters[1].text.includes('Chlorophyll') && !chapters[1].text.includes('Platelets'));
});
test('the old Sinhala font becomes real Sinhala letters', () => {
  assert.equal(scriptOf('mgqk msgqj'.repeat(3)) === 'old' || /[\u0D80-\u0DFF]/.test(fromOldFont('mgqk')), true);
  assert.match(fromOldFont('mgqk'), /^[\u0D80-\u0DFF\u200D]+$/);
});
test('days in a row: today does not break them, a missed day does', () => {
  const days = [day('2026-12-20', true), day('2026-12-22', true), day('2026-12-23', true)];
  assert.equal(streakOf(days, '2026-12-24'), 2);
  assert.equal(streakOf([...days, day('2026-12-24', true)], '2026-12-24'), 3);
  assert.equal(streakOf(days, '2026-12-25'), 0);
  assert.equal(streakOf([day('2026-12-31', true), day('2027-01-01', true)], '2027-01-01'), 2);
  assert.equal(dateKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});
test('a subject goes through three levels in each chapter and then begins again', () => {
  assert.deepEqual(after({ at: 0, step: 0 }, 2), { at: 0, step: 1 });
  assert.deepEqual(after({ at: 0, step: 2 }, 2), { at: 1, step: 0 });
  assert.deepEqual(after({ at: 1, step: 2 }, 2), { at: 0, step: 0 });
  const book = { id: 'b', subjectId: 's1', createdAt: 1, chapters: [{ title: 'Blood', text: BLOOD, page: 1 }] } as unknown as Book;
  assert.deepEqual(unitsOf(subject, [book], ['Cells']).map((u) => u.title), ['Blood']);
  assert.deepEqual(unitsOf(subject, [], ['Cells']).map((u) => u.title), ['Cells']);
});
test('a level without AI has tasks with an answer in them, about the chapter', () => {
  for (const step of [0, 1, 2]) {
    const level = builtInLevel({ kind: 'science', title: 'Blood', text: BLOOD, step, seed: 7 });
    assert.ok(level && level.tasks.length >= 4, `step ${step}: ${level?.tasks.length}`);
    for (const t of level.tasks) if (t.kind === 'choose') assert.ok(t.options.some((o) => o.right));
    assert.equal(new Set(level.tasks.map((t) => t.id)).size, level.tasks.length);
  }
  const maths = builtInLevel({ kind: 'maths', title: 'Linear equations', text: '', step: 0, seed: 3 });
  assert.ok(maths && maths.tasks.length >= 4);
  assert.equal(weakLevel([], 1), undefined);
});
test('papers have the form of the real exam', () => {
  const max = (kind: string, standard: 'ol' | 'al') => { const b = blueprint({ kind, standard, format: 'both', size: 'full' }); return { b, sum: (n: number) => b.parts.filter((p) => p.paper === n).reduce((k, p) => k + p.answer * p.marks, 0) }; };
  const ol = max('science', 'ol');
  assert.deepEqual([ol.b.parts[0].count, ol.b.parts[0].options, ol.sum(1), ol.sum(2), ...ol.b.minutes], [40, 4, 80, 120, 60, 180]);
  const al = max('physics', 'al');
  assert.deepEqual([al.b.parts[0].count, al.b.parts[0].options, al.sum(2)], [50, 5, 1000]);
  assert.ok(!max('maths', 'ol').b.parts.some((p) => p.kind === 'mcq'));
  assert.ok(blueprint({ kind: 'science', standard: 'ol', format: 'mcq', size: 'short' }).parts.every((p) => p.kind === 'mcq'));
  assert.ok(blueprint({ kind: 'science', standard: 'ol', format: 'essay', size: 'short' }).parts.every((p) => p.kind !== 'mcq'));
  assert.deepEqual([75, 74, 50, 35, 34].map((n) => gradeOf(n, 'ol')), ['A', 'B', 'C', 'S', 'W']);
  assert.equal(gradeOf(34, 'al'), 'F');
});
const part = (more: Partial<PaperPart> = {}): PaperPart => ({ id: 'p1', paper: 1, name: '', kind: 'mcq', count: 9, answer: 9, marks: 2, options: 4, weight: 1, questions: [], ...more }) as PaperPart;
test('questions are not repeated, have one right answer, and weak points get their share', () => {
  const units = [{ title: 'Blood', text: BLOOD, weak: true }, { title: 'Plants', text: PLANT }];
  const first = fillPart(part(), units, 'en', 5);
  assert.equal(first.length, 9);
  assert.equal(new Set(first.map(keyOf)).size, 9);
  for (const q of first) { assert.equal(q.kind, 'mcq'); if (q.kind === 'mcq') { assert.equal(q.options.length, 4); assert.equal(new Set(q.options).size, 4); assert.ok(q.options[q.right]); } }
  const weak = first.filter((q) => q.weak).length;
  assert.ok(Math.abs(weak / 9 - weakShare(units)) < 0.2, `${weak} of 9`);
  const used = new Set(first.map(keyOf));
  assert.ok(fillPart(part({ count: 4 }), units, 'en', 6, 4, used).every((q) => !used.has(keyOf(q))));
});
test('the result counts the best chosen questions, and says what is weak', () => {
  const q = (id: string, topic: string) => ({ id, kind: 'written', topic, skill: 'know', prompt: '', parts: [{ id: `${id}a`, label: '', ask: 'x', marks: 10, answer: '', points: [{ text: 'x', marks: 10 }] }] });
  const paper = { parts: [part({ id: 'e', kind: 'essay', count: 3, answer: 2, marks: 10, questions: [q('a', 'Blood'), q('b', 'Plants'), q('c', 'Cells')] as unknown as PaperPart['questions'] })] } as Pick<Paper, 'parts'>;
  const s = { startedAt: 0, clock: false, used: 0, picks: {}, texts: { aa: 'yes', 'ba=': '4' }, photos: {}, marks: { a: { got: 2, by: 'ai' }, b: { got: 10, by: 'app' } } } as PaperSitting;
  assert.deepEqual([resultOf(paper, s.marks).got, resultOf(paper, s.marks).max], [12, 20]);
  assert.deepEqual(paper.parts[0].questions.map((x) => tried(x, s)), [true, true, false]);
  assert.deepEqual(insight(paper, s).topics.map((t) => t.key).sort(), ['Blood', 'Plants']);
});
const { hasSums, makeSum, sumKinds, sumQuestion } = await import('../lib/math/sums.ts');
const { checkAnswer } = await import('../lib/math-verify.ts');
test('sums for maths chapters: one right answer, no doubles, and the app can check it', () => {
  const chapters = ['Percentages', 'Indices', 'Direct proportion', 'Rounding off and Scientific Notation', 'Pythagorean relation', 'Circumference of circle', 'Angles of a triangle', 'Number patterns', 'Binary numbers', 'Fractions', 'Algebraic expressions', 'Liquid measurements', 'Area', 'Probability', 'Sets', 'Simple interest', 'සමීකරණ', 'දත්ත නිරූපණය', 'ප්‍රතිශත', 'සංඛ්‍යා රටා'];
  for (const title of chapters) {
    assert.ok(hasSums(title), title);
    for (let kind = 0; kind < sumKinds(title); kind++) for (let seed = 1; seed < 150; seed++) {
      const s = makeSum(title, seed, kind, 'si')!;
      const said = `${title} ${kind} ${seed}: ${s.ask} ${s.answer} | ${s.wrong.join(' ; ')}`;
      assert.ok(s.wrong.length >= 3 && !s.wrong.includes(s.answer), said);
      assert.ok(!/NaN|undefined|Infinity/.test(said), said);
      assert.ok(/[\u0D80-\u0DFF]/.test(s.ask) || /^\$/.test(s.ask), said);
      const plain = (x: string) => x.replace(/\\frac\{(\d+)\}\{(\d+)\}/g, '$1/$2').replace(/ \\times 10\^\{(-?\d+)\}/, '*10^($1)').replace(/\^\{(\d+)\}/g, '^$1').replace(/^x = /, '');
      assert.equal(checkAnswer(s.check.answer, s.check.mode, '', s.check.answer)?.correct, true, said);
      assert.equal(checkAnswer(plain(s.answer), s.check.mode, '', s.check.answer)?.correct, true, said);
      for (const w of s.wrong) assert.notEqual(checkAnswer(plain(w), s.check.mode, '', s.check.answer)?.correct, true, `${said} -> ${w}`);
      assert.equal(sumQuestion(title, seed, kind, 'en', 'q')!.options!.length, 4, said);
    }
  }
  assert.ok(!hasSums('Loci and Constructions') && !hasSums('Equations') && !hasSums('Algebraic fractions'));
});
test('a level and a paper about a maths chapter ask about that chapter', () => {
  const level = builtInLevel({ kind: 'maths', title: 'Percentages', text: BLOOD, step: 1, seed: 4 })!;
  assert.equal(level.tasks.length, 6);
  assert.ok(level.tasks.every((t) => /%|percent/i.test(t.prompt)));
  const units = [{ title: 'ප්‍රතිශත', text: '', sums: true }, { title: 'භාග', text: '', sums: true }];
  const mcq = fillPart(part({ count: 10, options: 5 }), units, 'si', 9);
  assert.equal(mcq.length, 10);
  const long = fillPart(part({ kind: 'structured', count: 3, marks: 10 }), units, 'si', 9);
  assert.equal(long.length, 3);
  for (const q of long) if (q.kind === 'written') assert.equal(q.parts.reduce((n, p) => n + p.points.reduce((k, x) => k + x.marks, 0), 0), 10);
});
