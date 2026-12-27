'use client';
/** Connect the student's own subjects to their imported official textbook chapters. */
import type { Book, Material, Subject, TextbookChoice, TextbookLanguage } from '@/types';
import { db, newId } from '@/lib/storage/db';
import { newRun } from '@/stores/run';
import { kindOf } from './subjects';

export function textbookFor(subject: Subject, books: Book[]) {
  return books.find((book) => book.subjectId === subject.id);
}

/** The medium is chosen by the student; it is never guessed from a subject name. */
export async function findBooks(subject: Subject, language: TextbookLanguage): Promise<TextbookChoice[]> {
  const params = new URLSearchParams({ grade: String(subject.grade), language, subject: subject.kind, subjectName: kindOf(subject.kind).name });
  const response = await fetch(`/api/textbooks?${params}`);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'The textbook list could not be loaded.');
  return body.books ?? [];
}

export async function importBook(subject: Subject, bookId: string, language: TextbookLanguage): Promise<Book> {
  const response = await fetch('/api/textbooks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ grade: subject.grade, language, subject: subject.kind, subjectName: kindOf(subject.kind).name, bookId }) });
  const body = await response.json();
  if (!response.ok || !body.book) throw new Error(body.error || 'The textbook could not be imported.');
  const book = body.book;
  return { id: `book:${subject.id}:${bookId}`, name: book.name, size: book.size, pages: book.pages, script: book.script, subjectId: subject.id, chapters: book.chapters, source: book.source, createdAt: Date.now() };
}

/** Start the normal lesson generator with this book as its material, not as a hidden prompt. */
export async function startBookLesson(subject: Subject, book: Book): Promise<string> {
  const text = book.chapters.map((chapter) => `== ${chapter.title} (page ${chapter.page}) ==\n${chapter.text}`).join('\n\n').slice(0, 60_000);
  const material: Material = { id: newId('m'), name: book.name, mime: 'text/plain', size: text.length, text, createdAt: Date.now() };
  await db.materials.put(material);
  return newRun({
    prompt: `Teach ${subject.name} from the textbook “${book.name}”${subject.grade ? ` for Grade ${subject.grade}` : ''}.`,
    interactive: true,
    materialIds: [material.id],
    sources: book.source ? [{ title: book.source.title, url: book.source.url }] : [],
  });
}
