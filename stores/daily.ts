'use client';
/** The student's subjects, their school books, and the levels of each day. */
import { create } from 'zustand';
import type { Book, DailyLevel, Day, QuestLevel, QuestTask, QuizQuestion, ReviewItem, Standard, Subject, TextbookLanguage } from '@/types';
import { aiLevel, mayAsk } from '@/lib/api';
import { readBook } from '@/lib/books/read';
import { say } from '@/lib/i18n';
import { builtInLevel, weakLevel, windowOf } from '@/lib/quests/daily';
import { after, dateKey, unitsOf } from '@/lib/quests/days';
import { levelText, placeOf, starters, textOf } from '@/lib/quests/source';
import { kindOf } from '@/lib/quests/subjects';
import { importBook } from '@/lib/quests/textbooks';
import { log } from '@/lib/research';
import { db, newId, reviewId } from '@/lib/storage/db';
import { useLearning } from './learning';

/** Questions from before that can be asked again today. */
export const dueItems = (review: ReviewItem[], now = Date.now()) => review.filter((r) => !r.learnedAt && r.due <= now && (r.item || r.topic !== 'other')).sort((a, b) => b.wrong - a.wrong || a.due - b.due);
const LANGUAGE = { si: 'Sinhala', ta: 'Tamil', ar: 'Arabic' } as Record<string, string>;
let loading: Promise<void> | undefined;

interface Store {
  ready: boolean;
  subjects: Subject[];
  books: Book[];
  days: Day[];
  load: (again?: boolean) => Promise<void>;
  /** Makes the levels of today fit the subjects. Finished ones stay. */
  plan: () => Promise<void>;
  addSubject: (s: { kind: string; name: string; standard: Standard; grade: number; exam?: string }) => Promise<string>;
  change: (id: string, change: Partial<Subject>) => Promise<void>;
  removeSubject: (id: string) => Promise<() => Promise<void>>;
  addBook: (subjectId: string, file: File, onPage: (n: number, of: number) => void) => Promise<Book>;
  /** Add a textbook obtained through the official grade/language/subject catalog. */
  importOfficialBook: (subjectId: string, bookId: string, language: TextbookLanguage) => Promise<Book>;
  removeBook: (id: string) => Promise<void>;
  /** One more level in this subject today. */
  more: (subjectId: string) => Promise<string>;
  /** Writes the level when it is opened for the first time. */
  open: (levelId: string, signal: AbortSignal) => Promise<QuestLevel>;
  answered: (levelId: string, task: QuestTask, ok: boolean) => void;
  finish: (levelId: string, stars: 1 | 2 | 3, xp: number) => Promise<void>;
}
/** A task of a level as a quiz question, so a wrong one can come back on another day. */
function asked(task: QuestTask): QuizQuestion | undefined {
  if (task.kind === 'ask') return task.q;
  const base = { topic: 'other' as const, explanation: task.why ?? '', hints: ['Read it once more, slowly.', 'Cross out what cannot be right.', 'Think of the lesson or the chapter.', task.why ?? 'Look at the answer and say it in your own words.'] as QuizQuestion['hints'], points: 1 };
  const choices = task.kind === 'choose' ? task.options.map((o) => ({ text: o.text, right: o.right })) : task.kind === 'fill' ? task.words.map((w) => ({ text: w, right: w === task.answer })) : undefined;
  if (!choices) return undefined;
  return { ...base, id: newId('q'), kind: 'single', prompt: task.kind === 'fill' ? task.prompt.replace('___', '______') : task.prompt, options: choices.map((c, i) => ({ id: 'abcdef'[i], text: c.text })), correct: choices.flatMap((c, i) => (c.right ? ['abcdef'[i]] : [])) };
}

export const useDaily = create<Store>()((set, get) => {
  const saveDay = async (id: string, change: (d: Day) => Day) => {
    const day = get().days.find((d) => d.id === id);
    if (!day) return;
    const next = { ...change(day), updatedAt: Date.now() };
    set((s) => ({ days: s.days.map((d) => (d.id === id ? next : d)) }));
    await db.days.put(next);
  };
  const dayOf = (levelId: string) => get().days.find((d) => d.levels.some((l) => l.id === levelId));
  const units = (s: Subject) => unitsOf(s, get().books, starters(s));
  const levelFor = (s: Subject): DailyLevel => ({ id: newId('l'), subjectId: s.id, about: units(s)[s.at]?.title ?? units(s)[0]?.title ?? s.name, step: s.step });
  return {
    ready: false, subjects: [], books: [], days: [],
    load: async (again) => {
      if (loading && !again) return loading;
      loading = (async () => {
        const [subjects, books, days] = await Promise.all([db.subjects.orderBy('createdAt').toArray(), db.books.toArray(), db.days.orderBy('id').toArray()]);
        set({ subjects, books, days, ready: true });
      })();
      return loading;
    },
    plan: async () => {
      const { subjects, days, ready } = get();
      if (!ready || !subjects.length) return;
      const id = dateKey();
      const old = days.find((d) => d.id === id);
      const known = (old?.levels ?? []).filter((l) => l.doneAt || l.subjectId === 'weak' || subjects.some((s) => s.id === l.subjectId && units(s).some((u) => u.title === l.about)));
      const levels = [...known, ...subjects.filter((s) => !known.some((l) => l.subjectId === s.id)).map(levelFor)];
      // Old mistakes come first in the day, once there are enough of them for a level.
      const due = dueItems(useLearning.getState().review).length;
      if (due > 1 && !levels.some((l) => l.subjectId === 'weak')) levels.unshift({ id: newId('l'), subjectId: 'weak', about: 'Your weak points', step: 0 });
      // In the order of the subjects, also after one of them got a book.
      const place = (l: DailyLevel) => (l.subjectId === 'weak' ? -1 : subjects.findIndex((s) => s.id === l.subjectId));
      const firsts = levels.filter((l, i) => levels.findIndex((x) => x.subjectId === l.subjectId) === i).sort((a, b) => place(a) - place(b));
      levels.splice(0, levels.length, ...firsts, ...levels.filter((l) => !firsts.includes(l)));
      const same = old && old.levels.length === levels.length && old.levels.every((l, i) => l.id === levels[i].id);
      if (same) return;
      const day: Day = { id, levels, createdAt: old?.createdAt ?? Date.now(), updatedAt: Date.now() };
      set((s) => ({ days: [...s.days.filter((d) => d.id !== id), day] }));
      await db.days.put(day);
    },
    addSubject: async (s) => {
      const now = Date.now();
      const row: Subject = { ...s, id: newId('s'), topics: [], at: 0, step: 0, createdAt: now, updatedAt: now };
      set((x) => ({ subjects: [...x.subjects, row] }));
      await db.subjects.put(row);
      log({ tool: 'daily', action: 'subject', note: s.kind });
      return row.id;
    },
    change: async (id, change) => {
      const old = get().subjects.find((s) => s.id === id);
      if (!old) return;
      const next = { ...old, ...change, updatedAt: Date.now() };
      set((x) => ({ subjects: x.subjects.map((s) => (s.id === id ? next : s)) }));
      await db.subjects.put(next);
      // Another chapter means another level today.
      if (change.at !== undefined || change.topics) { const day = get().days.find((d) => d.id === dateKey()); if (day?.levels.some((l) => l.subjectId === id && !l.doneAt)) await saveDay(day.id, (d) => ({ ...d, levels: d.levels.map((l) => (l.subjectId === id && !l.doneAt ? levelFor(next) : l)) })); }
    },
    removeSubject: async (id) => {
      const subject = get().subjects.find((s) => s.id === id)!;
      const books = get().books.filter((b) => b.subjectId === id);
      const today = get().days.find((d) => d.id === dateKey());
      set((x) => ({ subjects: x.subjects.filter((s) => s.id !== id), books: x.books.filter((b) => b.subjectId !== id) }));
      await db.subjects.delete(id);
      await db.books.bulkDelete(books.map((b) => b.id));
      if (today) await saveDay(today.id, (d) => ({ ...d, levels: d.levels.filter((l) => l.subjectId !== id || l.doneAt) }));
      return async () => { await db.subjects.put(subject); await db.books.bulkPut(books); await get().load(true); await get().plan(); };
    },
    addBook: async (subjectId, file, onPage) => {
      const read = await readBook(file, onPage);
      const book: Book = { ...read, id: newId('b'), subjectId, createdAt: Date.now() };
      const first = !get().books.some((b) => b.subjectId === subjectId);
      await db.books.put(book);
      set((s) => ({ books: [...s.books, book] }));
      // The levels follow the first book from its first chapter.
      if (first) await get().change(subjectId, { at: 0, step: 0 });
      log({ tool: 'daily', action: 'book', note: `${book.chapters.length} chapters` });
      return book;
    },
    importOfficialBook: async (subjectId, bookId, language) => {
      const subject = get().subjects.find((s) => s.id === subjectId);
      if (!subject) throw new Error('This subject is gone.');
      const book = await importBook(subject, bookId, language);
      if (get().books.some((b) => b.subjectId === subjectId && b.source?.url === book.source?.url)) throw new Error('This textbook is already in your books.');
      const first = !get().books.some((b) => b.subjectId === subjectId);
      await db.books.put(book);
      set((s) => ({ books: [...s.books, book] }));
      if (first) await get().change(subjectId, { at: 0, step: 0 });
      await get().plan();
      log({ tool: 'daily', action: 'book', note: `${book.chapters.length} chapters` });
      return book;
    },
    removeBook: async (id) => {
      const book = get().books.find((b) => b.id === id);
      if (!book) return;
      await db.books.delete(id);
      set((s) => ({ books: s.books.filter((b) => b.id !== id) }));
      await get().change(book.subjectId, { at: 0, step: 0 });
    },
    more: async (subjectId) => {
      const subject = get().subjects.find((s) => s.id === subjectId)!;
      const level = levelFor(subject);
      await saveDay(dateKey(), (d) => ({ ...d, levels: [...d.levels, level] }));
      return level.id;
    },
    open: async (levelId, signal) => {
      const day = dayOf(levelId);
      const level = day?.levels.find((l) => l.id === levelId);
      if (!day || !level) throw new Error('This level is gone.');
      if (level.level) return level.level;
      const keep = async (made: QuestLevel, engine: DailyLevel['engine']) => { await saveDay(day.id, (d) => ({ ...d, levels: d.levels.map((l) => (l.id === levelId ? { ...l, level: made, engine } : l)) })); return made; };
      const seed = Math.floor(Math.random() * 1e6);
      if (level.subjectId === 'weak') {
        const made = weakLevel(dueItems(useLearning.getState().review), seed);
        if (!made) throw new Error('Nothing is waiting. You practised all of it.');
        return keep(made, 'built-in');
      }
      const subject = get().subjects.find((s) => s.id === level.subjectId)!;
      const unit = units(subject).find((u) => u.title === level.about) ?? { title: level.about };
      const { text, ready } = await textOf(unit);
      if (mayAsk()) {
        const script = unit.book ? get().books.find((b) => b.id === unit.book)?.script : undefined;
        const made = await aiLevel({ subject: subject.name, title: unit.title, text: windowOf(text, level.step), level: levelText(subject), step: level.step, language: LANGUAGE[script ?? ''] ?? '' }, signal);
        if (made) return keep(made, 'model');
      }
      const made = builtInLevel({ kind: subject.kind, title: unit.title, text, step: level.step, seed, ready });
      if (!made) throw new Error(text ? say('“{title}” has too little text to ask about. Choose another chapter.', { title: unit.title }) : say('The app found nothing about “{title}”. Upload your school book, or check the internet.', { title: unit.title }));
      return keep(made, 'built-in');
    },
    answered: (levelId, task, ok) => {
      const level = dayOf(levelId)?.levels.find((l) => l.id === levelId);
      const q = asked(task);
      if (!level || !q) return;
      const again = task.kind === 'ask' ? task.review : undefined;
      if (ok) return void useLearning.getState().gotRight([again ?? reviewId(q.topic, q.prompt)]);
      const mine = level.subjectId === 'weak' ? {} : { lessonId: placeOf(level.subjectId, level.about), lesson: level.about };
      void useLearning.getState().addMistake({ topic: q.topic, errorType: 'other', question: q.prompt, source: 'daily', item: q, ...mine, ...(again ? { again } : {}) });
    },
    finish: async (levelId, stars, xp) => {
      const day = dayOf(levelId);
      const level = day?.levels.find((l) => l.id === levelId);
      if (!day || !level) return;
      const first = !level.doneAt;
      await saveDay(day.id, (d) => ({ ...d, levels: d.levels.map((l) => (l.id === levelId ? { ...l, stars: Math.max(stars, l.stars ?? 0) as 1 | 2 | 3, xp: Math.max(xp, l.xp ?? 0), doneAt: l.doneAt ?? Date.now() } : l)) }));
      const subject = get().subjects.find((s) => s.id === level.subjectId);
      // Only the level the subject is waiting for moves it on. An old one that is played again does not.
      if (first && subject && units(subject)[subject.at]?.title === level.about && subject.step === level.step) { const next = after(subject, units(subject).length); const row = { ...subject, ...next, updatedAt: Date.now() }; set((s) => ({ subjects: s.subjects.map((x) => (x.id === row.id ? row : x)) })); await db.subjects.put(row); }
      log({ tool: 'daily', action: 'finish', note: `${kindOf(subject?.kind ?? '').name} ${stars}` });
    },
  };
});
