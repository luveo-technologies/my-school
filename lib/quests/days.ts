/** Dates, days in a row, and which part of a subject comes next. No storage and no network, so it is easy to test. */
import type { Book, Day, Subject } from '@/types';

/** The date where the student is, such as 2026-12-24. */
export const dateKey = (at: number | Date = Date.now()): string => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const shift = (key: string, days: number) => { const [y, m, d] = key.split('-').map(Number); return dateKey(new Date(y, m - 1, d + days, 12)); };
const counts = (day?: Day) => !!day?.levels.some((l) => l.doneAt);

/** Days in a row with at least one level. Today does not break it while it is still going on. */
export function streakOf(days: Day[], today = dateKey()): number {
  const by = new Map(days.map((d) => [d.id, d]));
  let at = counts(by.get(today)) ? today : shift(today, -1);
  let n = 0;
  while (counts(by.get(at))) { n++; at = shift(at, -1); }
  return n;
}
/** Monday to Sunday of this week: the date, and how many levels were done. */
export function weekOf(days: Day[], today = dateKey()): { id: string; done: number; of: number }[] {
  const [y, m, d] = today.split('-').map(Number);
  const monday = shift(today, -((new Date(y, m - 1, d, 12).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => { const id = shift(monday, i); const day = days.find((x) => x.id === id); return { id, done: day?.levels.filter((l) => l.doneAt).length ?? 0, of: day?.levels.length ?? 0 }; });
}
export const xpOf = (days: Day[]) => days.reduce((n, d) => n + d.levels.reduce((k, l) => k + (l.xp ?? 0), 0), 0);

export interface Unit { title: string; /** The text of a book chapter. */ text?: string; lessonId?: string; book?: string }
/** Everything the levels of a subject go through: the chapters of its books, then what the student typed, or else a few good topics to begin with. */
export function unitsOf(subject: Subject, books: Book[], starters: readonly string[]): Unit[] {
  const mine = books.filter((b) => b.subjectId === subject.id).sort((a, b) => a.createdAt - b.createdAt);
  const own: Unit[] = [...mine.flatMap((b) => b.chapters.map((c) => ({ title: c.title, text: c.text, book: b.id }))), ...subject.topics.map((t) => ({ title: t.title, lessonId: t.lessonId }))];
  return own.length ? own : starters.map((title) => ({ title }));
}
export const LEVELS_EACH = 3;
/** Where a subject stands after one more finished level. After the third one, the next chapter begins. */
export const after = ({ at, step }: Pick<Subject, 'at' | 'step'>, units: number) => (step + 1 < LEVELS_EACH ? { at, step: step + 1 } : { at: units ? (at + 1) % units : 0, step: 0 });
