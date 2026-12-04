'use client';
/** The student's memory: mistakes, what still needs practice, saved formulas and quiz results. */
import { create } from 'zustand';
import type { ErrorType, Mistake, PocketFormula, QuizQuestion, ReviewItem, TopicId } from '@/types';
import { db, newId, type QuizResult, reviewId } from '@/lib/storage/db';
import type { FormulaCard } from '@/lib/content/formulas';
import { useSettings } from './settings';

interface Store {
  ready: boolean;
  mistakes: Mistake[];
  review: ReviewItem[];
  pocket: PocketFormula[];
  results: QuizResult[];
  load: () => Promise<void>;
  addMistake: (m: { topic: TopicId; errorType: ErrorType; question: string; source: Mistake['source']; item?: QuizQuestion; lessonId?: string; lesson?: string; again?: string }) => Promise<void>;
  /** Marks things from the practice list as answered right today. */
  gotRight: (ids: string[]) => Promise<void>;
  save: (card: FormulaCard) => Promise<void>;
  remove: (id: string) => Promise<void>;
  addResult: (r: Omit<QuizResult, 'id' | 'at'>) => Promise<void>;
}
const DAY = 86_400_000;
export const useLearning = create<Store>()((set, get) => ({
  ready: false,
  mistakes: [],
  review: [],
  pocket: [],
  results: [],
  load: async () => {
    const [mistakes, review, pocket, results] = await Promise.all([db.mistakes.orderBy('at').toArray(), db.review.orderBy('due').toArray(), db.pocket.orderBy('savedAt').reverse().toArray(), db.results.orderBy('at').toArray()]);
    set({ mistakes, review, pocket, results, ready: true });
  },
  addMistake: async ({ item, lessonId, lesson, again, ...m }) => {
    const { research } = useSettings.getState();
    const row: Mistake = { ...m, id: newId('m'), at: Date.now(), studentCode: research.on ? research.code : null };
    set((s) => ({ mistakes: [...s.mistakes, row] }));
    await db.mistakes.put(row);
    // A question outside maths can only be asked again when all of it is known.
    if (m.topic === 'other' && !item && !again) return;
    const id = reviewId(m.topic, m.question);
    // A wrong answer while practising a maths topic counts for what is already on the list.
    const old = get().review.find((r) => r.id === (again ?? id)) ?? (m.source === 'practice' && m.topic !== 'other' ? get().review.find((r) => r.topic === m.topic && !r.learnedAt) : undefined);
    const next: ReviewItem = { ...(old ?? { id, topic: m.topic, question: m.question, ...(item ? { item } : {}), ...(lessonId ? { lessonId, lesson } : {}), wrong: 0, studentCode: row.studentCode }), wrong: (old?.wrong ?? 0) + 1, right: 0, at: row.at, due: row.at };
    delete next.learnedAt;
    set((s) => ({ review: [...s.review.filter((r) => r.id !== next.id), next] }));
    await db.review.put(next);
  },
  gotRight: async (ids) => {
    const now = Date.now();
    const rows = get().review.filter((r) => ids.includes(r.id) && !r.learnedAt && r.due <= now).map((r): ReviewItem => ({ ...r, right: r.right + 1, at: now, ...(r.right ? { learnedAt: now } : { due: now + DAY * 0.8 }) }));
    if (!rows.length) return;
    set((s) => ({ review: s.review.map((r) => rows.find((x) => x.id === r.id) ?? r) }));
    await db.review.bulkPut(rows);
  },
  save: async (card) => {
    const row = { ...card, savedAt: Date.now() };
    set((s) => ({ pocket: [row, ...s.pocket.filter((p) => p.id !== card.id)] }));
    await db.pocket.put(row);
  },
  remove: async (id) => {
    set((s) => ({ pocket: s.pocket.filter((p) => p.id !== id) }));
    await db.pocket.delete(id);
  },
  addResult: async (r) => {
    const row = { ...r, id: newId('r'), at: Date.now() };
    set((s) => ({ results: [...s.results, row] }));
    await db.results.put(row);
  },
}));

export interface ReviewGroup { key: string; topic: TopicId; lesson: string; items: ReviewItem[]; due: ReviewItem[] }
/** What still needs practice, by maths topic or by lesson. The group with the most to do now comes first. */
export function groupReview(review: ReviewItem[], now = Date.now()): ReviewGroup[] {
  const groups = new Map<string, ReviewGroup>();
  for (const r of review) {
    if (r.learnedAt) continue;
    const key = r.topic === 'other' ? `lesson:${r.lessonId ?? ''}` : r.topic;
    const g = groups.get(key) ?? { key, topic: r.topic, lesson: r.lesson ?? '', items: [], due: [] };
    g.items.push(r);
    if (r.due <= now) g.due.push(r);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.due.length - a.due.length || b.items.length - a.items.length);
}
/** Mistakes per topic in the last 60 days. */
export function countTopics(mistakes: Mistake[]): Record<string, number> {
  const since = Date.now() - 60 * 86_400_000;
  const out: Record<string, number> = {};
  for (const m of mistakes) if (m.at > since) out[m.topic] = (out[m.topic] ?? 0) + 1;
  return out;
}
export const weakTopics = () => countTopics(useLearning.getState().mistakes);
