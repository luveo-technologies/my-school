'use client';
/** Finds the text behind a chapter, a lesson or a typed topic. */
import type { Course, PaperWish, QuizQuestion, ReviewItem, Subject } from '@/types';
import { textAbout } from '@/lib/api';
import { TOPIC_NAMES } from '@/lib/config';
import { materialOf } from '@/lib/content/make';
import { gapWords } from './gaps';
import type { PracticeTopic } from '@/lib/math/generators';
import type { Unit as Ask } from '@/lib/papers/build';
import { STANDARDS } from '@/lib/papers/format';
import { groupReview, useLearning } from '@/stores/learning';
import { useLibrary } from '@/stores/library';
import { maths } from './daily';
import { unitsOf, type Unit } from './days';
import { hasSums } from '@/lib/math/sums';
import { isMaths, kindOf } from './subjects';
import { insight } from '@/lib/papers/format';
import type { Book, Paper } from '@/types';

export const starters = (s: Subject) => kindOf(s.kind).starters;
export const levelText = (s: Pick<Subject, 'standard' | 'grade' | 'exam'>) => (s.standard === 'term' ? `a school in Sri Lanka, Grade ${s.grade}` : s.standard === 'other' ? `${s.exam || 'an exam'}, Grade ${s.grade}` : `the ${STANDARDS[s.standard].name} exam in Sri Lanka`);
/** The place where mistakes about one chapter of a subject are kept. */
export const placeOf = (subjectId: string, title: string) => `s:${subjectId}:${title}`;

const seen = new Map<string, string>();
const quizOf = (c?: Course): QuizQuestion[] => c?.scenes.flatMap((s) => (s.content?.type === 'quiz' ? s.content.questions : [])) ?? [];
/** An article about a typed topic, looked up once. Empty when there is none or no internet. */
async function article(title: string): Promise<string> {
  const old = seen.get(title);
  if (old !== undefined) return old;
  const text = await textAbout(title).catch(() => '');
  if (text) seen.set(title, text);
  return text;
}
export async function textOf(unit: Unit, kind: string): Promise<{ text: string; ready: QuizQuestion[] }> {
  if (unit.text) return { text: unit.text, ready: [] };
  const course = unit.lessonId ? useLibrary.getState().courses.find((c) => c.id === unit.lessonId) : undefined;
  if (course) return { text: materialOf(course), ready: quizOf(course) };
  // The app makes its own sums for the maths topics it knows.
  return { text: isMaths(kind) && (hasSums(unit.title) || maths(unit.title)) ? '' : await article(unit.title), ready: [] };
}

/* ---------- Weak points ---------- */
export interface WeakPoint { key: string; title: string; /** Questions that were wrong and are not yet learned. */ wrong: number; /** From papers, 0 to 100. */ /** How strong the student is here, from 0 to 100. */ percent: number; kind?: string; items: ReviewItem[]; maths?: PracticeTopic; subjectId?: string; lessonId?: string }
/** What this student has to work on, from quizzes, practice, daily levels and papers. The weakest one comes first. */
export function weakPoints(review: ReviewItem[], papers: Paper[], subjects: Subject[]): WeakPoint[] {
  const points = new Map<string, WeakPoint>();
  for (const g of groupReview(review)) {
    const place = g.key.match(/^lesson:s:([^:]+):(.+)$/s);
    const title = g.topic !== 'other' ? TOPIC_NAMES[g.topic].en : place?.[2] ?? g.lesson;
    if (!title) continue;
    points.set(title.toLowerCase(), { key: g.key, title, wrong: g.items.length, percent: Math.round(100 / (g.items.length + 2)), items: g.items, ...(g.topic !== 'other' ? { maths: g.topic, kind: 'maths' } : place ? { subjectId: place[1], kind: subjects.find((s) => s.id === place[1])?.kind } : { lessonId: g.key.slice(7) }) });
  }
  // The newest papers say most about today.
  const scores = new Map<string, { title: string; got: number; max: number; paper: Paper }>();
  for (const p of [...papers].filter((x) => x.sitting?.endedAt).sort((a, b) => b.sitting!.endedAt! - a.sitting!.endedAt!).slice(0, 6)) for (const t of insight(p, p.sitting!).topics) { const k = t.key.toLowerCase(); const row = scores.get(k) ?? { title: t.key, got: 0, max: 0, paper: p }; row.got += t.got; row.max += t.max; scores.set(k, row); }
  for (const [k, s] of scores) {
    // One wrong answer says less than five. With few questions the number stays nearer to the middle.
    const percent = Math.round(((s.got + 1) / (s.max + 2)) * 100);
    const old = points.get(k);
    if (old) old.percent = Math.min(percent, old.percent);
    else if (percent < 60) points.set(k, { key: `topic:${s.title}`, title: s.title, wrong: 0, percent, kind: s.paper.wish.kind, items: [], ...(isMaths(s.paper.wish.kind) && maths(s.title) ? { maths: maths(s.title)! } : {}), subjectId: s.paper.wish.from.type === 'subject' ? s.paper.wish.from.id : undefined, lessonId: s.paper.wish.from.type === 'lesson' ? s.paper.wish.from.id : undefined });
  }
  return [...points.values()].sort((a, b) => a.percent - b.percent || b.wrong - a.wrong);
}

/* ---------- What a paper is made from ---------- */
export async function unitsFor(wish: PaperWish, all: { subjects: Subject[]; books: Book[]; papers: Paper[] }): Promise<Ask[]> {
  const { from, kind } = wish;
  const weak = weakPoints(useLearning.getState().review, all.papers, all.subjects);
  const titled = (s: Subject | undefined, title: string) => (s ? unitsOf(s, all.books, starters(s)).find((u) => u.title === title) : undefined);
  const fromPoint = async (p: WeakPoint): Promise<Ask> => {
    if (p.maths) return { title: p.title, text: '', maths: p.maths, weak: true };
    const unit = titled(all.subjects.find((s) => s.id === p.subjectId), p.title) ?? (p.lessonId ? { title: p.title, lessonId: p.lessonId } : { title: p.title });
    const { text } = await textOf(unit, p.kind ?? kind);
    return { title: p.title, text, weak: true, ...(isMaths(p.kind ?? kind) && hasSums(p.title) ? { sums: true } : {}), ready: p.items.flatMap((r) => r.item ?? []) };
  };
  const make = async (u: Unit): Promise<Ask> => {
    const { text, ready } = await textOf(u, kind);
    const sums = isMaths(kind) && hasSums(u.title);
    const topic = !sums && isMaths(kind) && (!text || !gapWords(text)) ? maths(u.title) : null;
    const point = weak.find((w) => w.title.toLowerCase() === u.title.toLowerCase());
    return { title: u.title, text, ...(topic ? { maths: topic } : {}), ...(sums ? { sums } : {}), ready: [...ready, ...(point?.items.flatMap((r) => r.item ?? []) ?? [])], ...(wish.focus && point ? { weak: true } : {}) };
  };
  if (from.type === 'weak') return Promise.all(weak.filter((w) => !from.keys?.length || from.keys.includes(w.key)).slice(0, 10).map(fromPoint));
  if (from.type === 'lesson') {
    const course = useLibrary.getState().courses.find((c) => c.id === from.id);
    if (!course) return [];
    const mine = { title: course.title, lessonId: course.id };
    const main = await make(mine);
    if (!main.maths && course.topic !== 'other') main.maths = course.topic;
    const own = weak.filter((w) => (w.lessonId === course.id || (w.maths && w.maths === course.topic)));
    return wish.focus && own.length ? [main, ...(await Promise.all(own.map(fromPoint))).map((u) => ({ ...u, text: u.text || main.text }))] : [main];
  }
  const subject = all.subjects.find((s) => s.id === from.id);
  if (!subject) return [];
  const units = unitsOf(subject, all.books, starters(subject));
  const chosen = from.units?.length ? from.units.flatMap((i) => units[i] ?? []) : units;
  // A long book: every chapter gets its turn, but not more than the paper has questions for.
  return (await Promise.all(chosen.slice(0, 24).map(make))).filter((u) => u.maths || u.sums || u.text || u.ready?.length);
}
