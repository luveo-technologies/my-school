'use client';
/** Opens a school book in the browser: no size limit of a server, nothing is sent anywhere, and it works offline. */
import type { Book } from '@/types';
import { MAX_BOOK_MB } from '@/lib/config';
import { readMaterial } from '@/lib/files';
import { chaptersOf, cleanText } from './chapters';
import { readPdfBytes } from './pdf';

type Read = Pick<Book, 'name' | 'size' | 'pages' | 'script' | 'chapters'>;
export const BOOK_FILES = '.pdf,.txt,.md,.png,.jpg,.jpeg,.webp';
const bare = (name: string) => name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim();

async function readPdf(file: File, onPage: (n: number, of: number) => void) {
  return readPdfBytes(new Uint8Array(await file.arrayBuffer()), onPage);
}
export async function readBook(file: File, onPage: (n: number, of: number) => void): Promise<Read> {
  if (file.size > MAX_BOOK_MB * 1_048_576) throw new Error('This book is too large. Split it, or upload one chapter.');
  const base = { name: bare(file.name), size: file.size };
  const end = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (end === 'pdf') {
    const { pages, marks } = await readPdf(file, onPage);
    if (pages.join('').replace(/\s/g, '').length < 400) throw new Error('This PDF has no text in it, only pictures of pages. Upload photos of the pages instead, or type the topics.');
    const { chapters, script } = chaptersOf(pages, marks);
    if (!chapters.length) throw new Error('The app found no text to learn from in this book.');
    return { ...base, pages: pages.length, script: script as Read['script'], chapters };
  }
  if (end === 'txt' || end === 'md') {
    const text = (await file.text()).slice(0, 2_000_000);
    // In a text file, lines that begin with # are the chapters.
    const parts = text.split(/^#{1,2}\s+/m);
    const chapters = parts.length > 2 ? parts.slice(1).map((p, i) => ({ title: p.split('\n')[0].trim(), page: i + 1, text: cleanText([p.split('\n').slice(1).join('\n')]) })).filter((c) => c.text.length > 80) : [];
    if (chapters.length) return { ...base, pages: chapters.length, script: chaptersOf([text]).script as Read['script'], chapters };
    const { chapters: cut, script } = chaptersOf(text.match(/[\s\S]{1,3000}(?:\n|$)/g) ?? [text]);
    if (!cut.length) throw new Error('This file has too little text in it.');
    return { ...base, pages: cut.length, script: script as Read['script'], chapters: cut.map((c) => (cut.length === 1 ? { ...c, title: base.name } : c)) };
  }
  const photo = await readMaterial(file);
  if (photo.text.trim().length < 80) throw new Error('The words in a photo can only be read with an AI model. Add a key in Settings, or upload a PDF.');
  const { script } = chaptersOf([photo.text]);
  return { ...base, pages: 1, script: script as Read['script'], chapters: [{ title: base.name, page: 1, text: photo.text }] };
}
