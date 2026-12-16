/** One daily level: six short tasks that take about five minutes. Made without a model, from the student's own book, lesson or topic. */
import type { QuestLevel, QuestTask, QuizQuestion, ReviewItem, TopicId } from '@/types';
import { questionsFor } from '@/lib/content/build';
import { guessTopic } from '@/lib/content/topics';
import { PRACTICE_TOPICS, seeded, shuffled, type PracticeTopic } from '@/lib/math/generators';
import { hasSums, sumQuestion } from '@/lib/math/sums';
import { gapsIn } from '@/lib/project/quest';
import { datesIn, makeQuestions, wordsIn, type Word } from '@/lib/tutor/general';
import { factsIn, sectionsOf } from './facts';
import { gapWords, linesOf } from './gaps';
import { isMaths } from './subjects';

export const STEPS = [
  { title: 'Words and facts', goal: 'Meet the words of this part.', icon: 'words' },
  { title: 'Look closer', goal: 'Use what you know about this part.', icon: 'think' },
  { title: 'Boss level', goal: 'Everything about this part, together.', icon: 'boss' },
] as const;
const TASKS = 6;

/** A window of a long chapter, so the three levels do not all ask about its beginning. */
export function windowOf(text: string, step: number, size = 9000): string {
  if (text.length <= size) return text;
  const last = text.length - size;
  const from = step === 0 ? 0 : step === 1 ? Math.round(last / 2) : last;
  const at = from ? text.indexOf('\n', from) + 1 || from : 0;
  return text.slice(at, at + size);
}
const goodWords = (list: Word[]) => list.filter((w) => w.word.split(/\s+/).length < 4 && !/^(what|this|these|it|there|which|following)\b/i.test(w.word) && w.meaning.length < 120);
export const maths = (title: string): PracticeTopic | null => { const t = guessTopic(title); return t === 'other' ? null : t; };

export const asTask = (q: QuizQuestion, id: string, review?: string): QuestTask => ({ id, kind: 'ask', prompt: q.prompt, why: q.explanation.split('\n')[0], q, ...(review ? { review } : {}) });

export interface DailySource { kind: string; title: string; text: string; step: number; seed: number; /** Questions from the quiz of a lesson. */ ready?: QuizQuestion[] }
/** Undefined when the text has too few facts to ask about. */
export function builtInLevel({ kind, title, text, step, seed, ready = [] }: DailySource): QuestLevel | undefined {
  const about = STEPS[step] ?? STEPS[0];
  const base = { id: `d${seed}`, title: about.title, goal: about.goal, icon: about.icon };
  // Sums come from the app's own makers, because a sentence out of a maths book is a poor question.
  if (isMaths(kind) && hasSums(title)) {
    const lang = /[\u0D80-\u0DFF]/.test(title) ? 'si' : 'en';
    const seen = new Set<string>();
    const list = Array.from({ length: TASKS * 4 }, (_, i) => sumQuestion(title, seed * 7 + step * 97 + i * 13, i, lang, `q${i}`)).filter((q): q is QuizQuestion => !!q && !seen.has(q.prompt) && !!seen.add(q.prompt)).slice(0, TASKS);
    if (list.length > 2) return { ...base, tasks: list.map((q, i) => asTask(q, `t${i}`)) };
  }
  const topic = isMaths(kind) ? maths(title) ?? (text ? null : PRACTICE_TOPICS[seed % PRACTICE_TOPICS.length]) : null;
  if (topic) {
    const list = questionsFor([topic], seed, TASKS, step === 0 ? 'guided' : step === 1 ? 'standard' : 'challenge');
    return { ...base, tasks: list.map((q, i) => asTask(q, `t${i}`)) };
  }
  const rand = seeded(seed + 11);
  if (gapWords(text)) {
    const tasks = linesOf(windowOf(text, step), seed + step * 97, TASKS - (step === 2 ? 1 : 0)).map((g, i): QuestTask => (i % 2 ? { id: `g${i}`, kind: 'fill', prompt: g.line.replace('______', '___'), why: g.full, words: shuffled(rand, [g.answer, ...g.others.slice(0, 3)]), answer: g.answer } : { id: `a${i}`, kind: 'choose', prompt: g.line, why: g.full, options: shuffled(rand, [g.answer, ...g.others.slice(0, 3)]).map((w) => ({ text: w, right: w === g.answer })) }));
    return tasks.length > 2 ? { ...base, tasks } : undefined;
  }
  const facts = factsIn(text);
  const part = factsIn(windowOf(text, step));
  const lines = shuffled(rand, sectionsOf(part, title).flatMap((s) => s.facts));
  const asks: QuestTask[] = makeQuestions(part.length > 800 ? part : facts, title, seed + step * 97, 5).map((q, i) => ({ id: `a${i}`, kind: 'choose', prompt: q.prompt, why: q.explanation.split('\n')[0], options: q.options!.map((o) => ({ text: o.text, right: q.correct!.includes(o.id) })) }));
  const said = new Set(asks.map((a) => a.why));
  const gaps = gapsIn(lines.filter((l) => !said.has(l)).slice(0, 14), rand).slice(0, 4).map((g, i) => ({ ...g, id: `g${i}` }));
  const words = shuffled(rand, goodWords(wordsIn(facts))).slice(0, 4);
  const match: QuestTask[] = words.length > 2 ? [{ id: 'match', kind: 'match', prompt: 'Join each word with its meaning.', pairs: words.map((w) => ({ a: w.word, b: w.meaning })) }] : [];
  const dates = datesIn(facts).sort((a, b) => a.year - b.year);
  const order: QuestTask[] = dates.length > 3 ? [{ id: 'order', kind: 'order', prompt: 'What happened first? Put them in order.', items: shuffled(rand, dates).slice(0, 4).sort((a, b) => a.year - b.year).map((d) => d.name), why: dates.map((d) => `${d.year}: ${d.name}`).slice(0, 4).join('\n') }] : [];
  const write: QuestTask = { id: 'write', kind: 'write', prompt: `Without looking: explain “${title}” to a friend who missed the class.`, words: 25, looksFor: ['It says what it is.', 'It has at least two true facts.', 'It is in your own words.'] };
  // The quiz of the student's own lesson is better than sentences cut from it.
  asks.unshift(...shuffled(seeded(seed), ready).slice(0, 3).map((q, i) => asTask(q, `r${i}`)));
  const plan = step === 0 ? [...asks.slice(0, 2), ...match, ...gaps.slice(0, 2), ...asks.slice(2)] : step === 1 ? [...gaps.slice(0, 2), ...asks.slice(0, 2), ...order, ...gaps.slice(2), ...asks.slice(2)] : [...asks.slice(0, 2), ...order, ...gaps.slice(0, 1), ...asks.slice(2, 4)];
  const tasks = step === 2 ? [...plan.slice(0, TASKS - 1), write] : plan.slice(0, TASKS);
  return tasks.length > (step === 2 ? 3 : 2) ? { ...base, tasks } : undefined;
}
/** The questions a student got wrong before. A maths topic gets a new sum of the same kind. */
export function weakLevel(items: ReviewItem[], seed: number): QuestLevel | undefined {
  const tasks = items.slice(0, TASKS).flatMap((r, i): QuestTask[] => {
    const q = r.item ?? (r.topic !== 'other' ? questionsFor([r.topic as Exclude<TopicId, 'other'>], seed + i * 7, 1, 'standard')[0] : undefined);
    return q ? [asTask(q, `w${i}`, r.id)] : [];
  });
  return tasks.length ? { id: `w${seed}`, title: 'Your weak points', goal: 'Things you got wrong before. Get them right on two days and they are done.', icon: 'boss', tasks } : undefined;
}
