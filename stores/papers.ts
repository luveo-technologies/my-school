'use client';
/** Model papers: making them, sitting them, and marking them. */
import { create } from 'zustand';
import type { AnswerPart, ExistingPaper, Paper, PaperMark, PaperPart, PaperQuestion, PaperSitting, PaperWish } from '@/types';
import { aiMark, aiQuestions, mayAsk } from '@/lib/api';
import { asQuiz, fillPart, keyOf, settle, weakShare, type Unit } from '@/lib/papers/build';
import { blueprint, marksOf, resultOf, tried } from '@/lib/papers/format';
import { MAX_EXISTING_PAPERS } from '@/lib/papers/existing';
import { checkAnswer } from '@/lib/math-verify';
import { seeded, shuffled } from '@/lib/math/generators';
import { levelText, placeOf, unitsFor } from '@/lib/quests/source';
import { isMaths } from '@/lib/quests/subjects';
import { log } from '@/lib/research';
import { db, newId, reviewId } from '@/lib/storage/db';
import { useDaily } from './daily';
import { useLearning } from './learning';

export const NEW_SITTING = (clock: boolean): PaperSitting => ({ startedAt: Date.now(), clock, used: 0, picks: {}, texts: {}, photos: {}, marks: {} });
interface Store {
  ready: boolean;
  papers: Paper[];
  /** How far each paper is that is being made in this tab. */
  making: Record<string, { done: number; of: number }>;
  marking: Record<string, boolean>;
  load: (again?: boolean) => Promise<void>;
  create: (wish: PaperWish, title: string, count: number, existingPapers?: ExistingPaper[]) => Promise<string[]>;
  retry: (id: string) => Promise<void>;
  remove: (id: string) => Promise<() => Promise<void>>;
  start: (id: string, clock: boolean) => void;
  sit: (id: string, change: (s: PaperSitting) => Partial<PaperSitting>) => void;
  handIn: (id: string) => Promise<void>;
  /** The student ticks the lines of the mark scheme that are in the answer. */
  tick: (id: string, question: PaperQuestion, line: number, on: boolean) => void;
  again: (id: string) => void;
}
let loading: Promise<void> | undefined;
/** Not more than this many questions in one call: a long answer takes minutes and breaks more often. */
const BATCH = { mcq: 10, short: 8, structured: 2, essay: 2 } as const;
/** Every paper that is being made, so that a second one does not repeat its questions. */
const stops = new Map<string, AbortController>();

/** Runs jobs a few at a time. */
async function pool<T>(jobs: (() => Promise<T>)[], size: number): Promise<T[]> {
  const out: T[] = [];
  let at = 0;
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, async () => { while (at < jobs.length) { const i = at++; out[i] = await jobs[i](); } }));
  return out;
}
const isDone = (q: PaperQuestion, m: PaperMark | undefined) => q.kind === 'mcq' || !!m;
/** Questions the student answered, or has to answer, that nobody has marked yet. */
export function unmarked(paper: Paper): PaperQuestion[] {
  const s = paper.sitting;
  if (!s?.endedAt) return [];
  return paper.parts.flatMap((p) => p.questions).filter((q) => !isDone(q, s.marks[q.id]) && tried(q, s));
}
export { tried };
export const wroteIn = (p: AnswerPart, s: PaperSitting) => [s.texts[p.id]?.trim(), p.check && s.texts[`${p.id}=`]?.trim() ? `Final answer: ${s.texts[`${p.id}=`].trim()}` : ''].filter(Boolean).join('\n');

/** Marks of sums the app can check: a right last line earns all of them, as in a real exam. Undefined when one of them needs a person. */
function byApp(q: PaperQuestion, s: PaperSitting): PaperMark | undefined {
  if (q.kind !== 'written' || !q.parts.every((p) => p.check)) return undefined;
  const ticks: boolean[] = [];
  let got = 0;
  for (const p of q.parts) {
    const typed = s.texts[`${p.id}=`]?.trim() ?? '';
    const right = !!typed && checkAnswer(typed, p.check!.mode, p.check!.statement, p.check!.answer)?.correct === true;
    // A wrong last line can still earn marks for the working, and someone has to read that.
    if (!right && (s.texts[p.id]?.trim() || s.photos[q.id]?.length)) return undefined;
    if (right) got += p.marks;
    ticks.push(...p.points.map(() => right));
  }
  return { got, by: 'app', ticks };
}

export const usePapers = create<Store>()((set, get) => {
  const timers = new Map<string, number>();
  const write = (paper: Paper, soon = false) => {
    clearTimeout(timers.get(paper.id));
    // Typing is saved after a short rest, so that every letter does not write the whole paper.
    if (soon) timers.set(paper.id, window.setTimeout(() => void db.papers.put(get().papers.find((p) => p.id === paper.id) ?? paper), 700));
    else void db.papers.put(paper);
  };
  const patch = (id: string, change: (p: Paper) => Partial<Paper>, soon = false) => {
    const old = get().papers.find((p) => p.id === id);
    if (!old) return;
    const next = { ...old, ...change(old), updatedAt: Date.now() };
    set((s) => ({ papers: s.papers.map((p) => (p.id === id ? next : p)) }));
    write(next, soon);
  };
  /** Wrong answers go to the list of things to practise, once for each sitting. */
  const note = (paper: Paper, questions: PaperQuestion[]) => {
    const { addMistake, gotRight } = useLearning.getState();
    const { from } = paper.wish;
    const right: string[] = [];
    void (async () => {
      for (const q of questions) {
        const part = paper.parts.find((p) => p.questions.includes(q))!;
        const share = (paper.sitting!.marks[q.id]?.got ?? 0) / marksOf(q, part);
        const topic = q.maths ?? 'other';
        const text = q.kind === 'mcq' ? q.prompt : [q.prompt, q.parts.map((p) => p.ask).join(' ')].filter(Boolean).join(' ');
        if (share >= 0.8) { right.push(reviewId(topic, text)); continue; }
        if (share >= 0.5) continue;
        const place = from.type === 'lesson' ? { lessonId: from.id, lesson: q.topic } : from.type === 'subject' ? { lessonId: placeOf(from.id!, q.topic), lesson: q.topic } : { lessonId: placeOf('weak', q.topic), lesson: q.topic };
        await addMistake({ topic, errorType: 'other', question: text.slice(0, 600), source: 'paper', ...(topic === 'other' ? place : {}), ...(q.kind === 'mcq' ? { item: asQuiz(q) } : {}) });
      }
      await gotRight(right);
    })();
  };

  async function make(paper: Paper): Promise<void> {
    const stop = new AbortController();
    stops.set(paper.id, stop);
    const { wish } = paper;
    const plan = blueprint(wish);
    const notes = [...plan.notes];
    const seed = Math.floor(Math.random() * 1e6);
    const progress = (done: number, of: number) => set((s) => ({ making: { ...s.making, [paper.id]: { done, of } } }));
    try {
      progress(0, 1);
      const daily = useDaily.getState();
      const units: Unit[] = await unitsFor(wish, { subjects: daily.subjects, books: daily.books, papers: get().papers });
      if (!units.length) throw new Error(wish.from.type === 'weak' ? 'There are no weak points yet. Do a few levels or a quiz first.' : 'The app found no text for this paper. Upload your school book, or check the internet.');
      const texts = units.some((u) => u.text || u.ready?.length || u.maths || u.sums);
      // Questions of the other papers of this subject are not asked again.
      const family = get().papers.filter((p) => p.id !== paper.id && p.wish.from.type === wish.from.type && p.wish.from.id === wish.from.id);
      const used = new Set(family.flatMap((p) => p.parts.flatMap((x) => x.questions.map(keyOf))));
      let model = false;
      if (mayAsk()) {
        const jobs = plan.parts.flatMap((part, k) => {
          const size = BATCH[part.kind];
          return Array.from({ length: Math.ceil(part.count / size) }, (_, i) => ({ part, k, i, count: Math.min(size, part.count - i * size) }));
        });
        let done = 0;
        progress(0, jobs.length);
        const order = shuffled(seeded(seed), units);
        const [weak, rest] = [order.filter((u) => u.weak), order.filter((u) => !u.weak)];
        const share = weakShare(units);
        let turn = 0;
        const run = async ({ part, k, i, count }: (typeof jobs)[number]) => {
          const most = Math.min(count, 5);
          const step = turn++;
          const from = (list: Unit[], n: number) => Array.from({ length: Math.min(n, list.length) }, (_, x) => list[(step * n + x) % list.length]);
          const mine = weak.length && rest.length ? [...from(weak, Math.max(1, Math.round(most * share))), ...from(rest, Math.max(1, most - Math.round(most * share)))] : from(order, most);
          const room = Math.min(6000, Math.floor(15_000 / mine.length));
          const ask = {
            subject: wish.subject, subjectKind: wish.kind, standard: wish.standard, grade: wish.grade, exam: wish.exam, ...(wish.term ? { term: wish.term } : {}), ...(wish.year !== undefined ? { year: wish.year } : {}), language: wish.language, part: part.id, kind: part.kind, count, marks: part.marks, options: part.options,
            units: mine.map((u) => { const spare = Math.max(0, u.text.length - room); const at = spare ? Math.floor((spare * ((step * 37 + i * 61) % 100)) / 100) : 0; return { title: u.title.slice(0, 200), text: u.text.slice(at, at + room), ...(u.weak ? { weak: true, wrong: (u.ready ?? []).slice(0, 5).map((q) => q.prompt.slice(0, 280)) } : {}) }; }),
            ...(share && share < 1 ? { share } : {}),
            used: [...new Set([...plan.parts[k].questions.map(keyOf), ...used])].slice(-40).map((t) => t.slice(0, 150)),
          };
          const got = await aiQuestions(ask, stop.signal);
          for (const q of got ?? []) if (part.questions.length < part.count && !used.has(keyOf(q))) { used.add(keyOf(q)); part.questions.push(q); model = true; }
          progress(++done, jobs.length);
        };
        await pool(jobs.map((j) => () => run(j)), 3);
        // One more try for what was left out because it had mistakes in it.
        const short = plan.parts.flatMap((part, k) => (part.questions.length < part.count && model ? [{ part, k, i: 9, count: Math.min(BATCH[part.kind], part.count - part.questions.length) }] : []));
        if (short.length) { progress(done, done + short.length); await pool(short.map((j) => () => run(j)), 3); }
      }
      if (stop.signal.aborted) return;
      let own = 0;
      // A chapter with no sums gives only words to fill in. When the whole maths book was chosen, the other chapters are better.
      const sums = units.filter((u) => u.maths || u.sums);
      const best = isMaths(wish.kind) && wish.from.type === 'subject' && !wish.from.units?.length && sums.length > 2 ? sums : units;
      plan.parts.forEach((part, k) => {
        const missing = part.count - part.questions.length;
        if (missing <= 0 || !texts) return;
        const more = fillPart(part, best, wish.language, seed + k * 9973, missing, used);
        more.forEach((q) => used.add(keyOf(q)));
        own += more.length;
        part.questions.push(...more);
      });
      const wanted = plan.parts.reduce((n, p) => n + p.count, 0);
      const parts = plan.parts.filter(settle);
      const now = parts.reduce((n, p) => n + p.count, 0);
      if (!now) throw new Error('This text has too few facts for a paper. Choose more chapters, or upload your school book.');
      if (now < wanted * 0.9) notes.push('The text had fewer questions in it than the exam asks, so this paper is shorter.');
      if (mayAsk() && own > 0) notes.push(model ? 'The app made some of these questions itself, because the AI did not give enough good ones.' : 'The AI did not answer, so the app made these questions from the text.');
      if (!model && wish.standard === 'al') notes.push('Made without AI, so the questions are easier than in the real A/L paper.');
      // Fewer questions need less time.
      const minutes = plan.minutes.map((m, i) => { const mine = plan.parts.filter((p) => p.paper === i + 1); return mine.length && parts.some((p) => p.paper === i + 1) ? m : 0; }) as [number, number];
      patch(paper.id, () => ({ parts, minutes, status: 'ready', engine: model ? 'model' : 'built-in', note: notes.length ? notes.join('\n') : undefined }));
      log({ tool: 'paper', action: 'made', note: `${wish.standard} ${wish.format} ${wish.size}` });
    } catch (error) {
      if (!stop.signal.aborted) patch(paper.id, () => ({ status: 'failed', note: error instanceof Error ? error.message : 'That did not work. Try again.' }));
    } finally {
      stops.delete(paper.id);
      set((s) => { const making = { ...s.making }; delete making[paper.id]; return { making }; });
    }
  }
  const mark = async (paper: Paper, questions: Extract<PaperQuestion, { kind: 'written' }>[]) => {
    const s = paper.sitting!;
    set((x) => ({ marking: { ...x.marking, [paper.id]: true } }));
    await pool(questions.map((q) => async () => {
      const m = await aiMark({ level: `${paper.wish.subject}, ${levelText(paper.wish)}`, prompt: q.prompt, parts: q.parts.map((p) => ({ ...p, wrote: wroteIn(p, s) })), images: s.photos[q.id] ?? [] });
      if (m) patch(paper.id, (p) => (p.sitting ? { sitting: { ...p.sitting, marks: { ...p.sitting.marks, [q.id]: m } } } : {}));
    }), 2);
    set((x) => { const marking = { ...x.marking }; delete marking[paper.id]; return { marking }; });
    const now = get().papers.find((p) => p.id === paper.id);
    if (now?.sitting) note(now, questions.filter((q) => now.sitting!.marks[q.id]?.by === 'ai'));
  };

  return {
    ready: false, papers: [], making: {}, marking: {},
    load: async (again) => {
      if (loading && !again) return loading;
      loading = db.papers.orderBy('updatedAt').reverse().toArray().then((rows) => {
        // Someone may be writing in one of them right now. Then the copy on the screen is the newer one.
        const mine = new Map(get().papers.map((p) => [p.id, p]));
        set({ papers: rows.map((r) => { const m = mine.get(r.id); return m && m.updatedAt >= r.updatedAt ? m : r; }).sort((a, b) => b.createdAt - a.createdAt), ready: true });
      });
      return loading;
    },
    create: async (wish, title, count, existingPapers = []) => {
      await Promise.all([get().load(), useDaily.getState().load()]);
      const now = Date.now();
      const before = get().papers.filter((p) => p.title === title).reduce((n, p) => Math.max(n, p.n), 0);
      const rows = Array.from({ length: count }, (_, i): Paper => ({ id: newId('x'), wish, n: before + i + 1, title, parts: [], minutes: [0, 0], status: 'making', engine: 'built-in', ...(existingPapers.length ? { existingPapers: existingPapers.slice(0, MAX_EXISTING_PAPERS) } : {}), past: [], createdAt: now - i, updatedAt: now }));
      set((s) => ({ papers: [...rows, ...s.papers], making: { ...s.making, ...Object.fromEntries(rows.map((r) => [r.id, { done: 0, of: 1 }])) } }));
      await db.papers.bulkPut(rows);
      // One after the other, so that the second paper knows the questions of the first.
      void (async () => { for (const r of rows) if (get().papers.some((p) => p.id === r.id)) await make(r); })();
      return rows.map((r) => r.id);
    },
    retry: async (id) => {
      patch(id, () => ({ status: 'making', note: undefined, parts: [] }));
      const paper = get().papers.find((p) => p.id === id);
      if (paper) await make(paper);
    },
    remove: async (id) => {
      const paper = get().papers.find((p) => p.id === id)!;
      stops.get(id)?.abort();
      clearTimeout(timers.get(id));
      set((s) => ({ papers: s.papers.filter((p) => p.id !== id) }));
      await db.papers.delete(id);
      return async () => { await db.papers.put(paper); set((s) => ({ papers: [...s.papers, paper].sort((a, b) => b.createdAt - a.createdAt) })); };
    },
    start: (id, clock) => { patch(id, () => ({ sitting: NEW_SITTING(clock) })); log({ tool: 'paper', action: 'start' }); },
    sit: (id, change) => patch(id, (p) => (p.sitting ? { sitting: { ...p.sitting, ...change(p.sitting) } } : {}), true),
    handIn: async (id) => {
      patch(id, (p) => {
        const s = p.sitting!;
        const marks: PaperSitting['marks'] = {};
        for (const part of p.parts) for (const q of part.questions) {
          if (q.kind === 'mcq') marks[q.id] = { got: s.picks[q.id] === q.right ? part.marks : 0, by: 'app' };
          else { const m = byApp(q, s) ?? (tried(q, s) ? undefined : { got: 0, by: 'app' as const, ticks: q.parts.flatMap((x) => x.points.map(() => false)) }); if (m) marks[q.id] = m; }
        }
        return { sitting: { ...s, marks, endedAt: Date.now() } };
      });
      const paper = get().papers.find((p) => p.id === id)!;
      const s = paper.sitting!;
      const chosen = (q: PaperQuestion) => { const part = paper.parts.find((p) => p.questions.includes(q))!; return part.answer === part.questions.length || tried(q, s); };
      note(paper, paper.parts.flatMap((p) => p.questions).filter((q) => s.marks[q.id] && chosen(q)));
      log({ tool: 'paper', action: 'hand-in', note: `${resultOf(paper, s.marks).percent}%` });
      const open = unmarked(paper).filter((q) => q.kind === 'written');
      if (open.length && mayAsk()) await mark(paper, open);
    },
    tick: (id, question, line, on) => {
      if (question.kind !== 'written') return;
      patch(id, (p) => {
        const s = p.sitting!;
        const points = question.parts.flatMap((x) => x.points);
        const old = s.marks[question.id];
        const ticks = points.map((_, i) => (i === line ? on : old?.ticks?.[i] ?? false));
        return { sitting: { ...s, marks: { ...s.marks, [question.id]: { ...old, by: 'student', ticks, got: points.reduce((n, x, i) => n + (ticks[i] ? x.marks : 0), 0) } } } };
      });
    },
    again: (id) => patch(id, (p) => ({ past: [...p.past, { at: p.sitting?.endedAt ?? Date.now(), percent: resultOf(p, p.sitting?.marks ?? {}).percent }].slice(-12), sitting: undefined })),
  };
});
export const partOf = (paper: Paper, q: PaperQuestion): PaperPart => paper.parts.find((p) => p.questions.includes(q))!;
