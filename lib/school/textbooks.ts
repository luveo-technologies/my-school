import { MAX_BOOK_MB } from '@/lib/config';
import { chaptersOf } from '@/lib/books/chapters';
import { readPdfBytes } from '@/lib/books/pdf';
import { publicUrl } from '@/lib/ai/guard';
import { limitedText } from '@/lib/http';
import { kindOf } from '@/lib/quests/subjects';
import type { Book, BookChapter, BookSource, TextbookChoice, TextbookLanguage } from '@/types';

export interface ImportedTextbook { name: string; size: number; pages: number; script: Book['script']; chapters: BookChapter[]; source: BookSource }

const BASE = 'http://www.edupub.gov.lk/';
const HOST = 'www.edupub.gov.lk';
const LANGUAGE_VALUE: Record<TextbookLanguage, string> = { en: '1', si: '2', ta: '3' };
const LANGUAGE_NAME: Record<TextbookLanguage, string> = { en: 'English', si: 'Sinhala', ta: 'Tamil' };
const EXTRA_WORDS: Record<string, string[]> = {
  maths: ['math', 'கணிதம்'], science: ['science', 'விஞ்ஞானம்'], english: ['english', 'ஆங்கிலம்'], sinhala: ['sinhala', 'சிங்களம்'], tamil: ['tamil', 'தமிழ்'],
  history: ['history', 'வரலாறு'], religion: ['religion', 'buddhism', 'hinduism', 'christianity', 'islam', 'சமயம்', 'பௌத்தம்', 'இந்து', 'கிறிஸ்தவம்', 'இஸ்லாம்', 'சைவ நெறி'], geography: ['geography', 'புவியியல்'], civics: ['civic', 'குடியுரிமைக் கல்வி'],
  commerce: ['business', 'accounting', 'commerce', 'வணிகம்', 'கணக்கியல்'], ict: ['information and communication', 'ict', 'computer', 'தகவல் மற்றும் தொடர்பாடல் தொழினுட்பவியல்', 'தொழினுட்ப'], health: ['health', 'physical education', 'சுகாதாரம்', 'உடற்கல்வி'],
  agriculture: ['agriculture', 'விவசாயம்'], arts: ['art', 'music', 'கலை', 'இசை'], physics: ['physics', 'இயற்பியல்'], chemistry: ['chemistry', 'வேதியியல்'], biology: ['biology', 'உயிரியல்'],
  'combined-maths': ['combined math', 'calculus', 'இணைந்த கணிதம்', 'கணக்கீடு'], economics: ['economics', 'பொருளியல்', 'பொருளாதார'],
};

function entity(code: string, hex = false) {
  const point = Number.parseInt(code, hex ? 16 : 10);
  if (!Number.isInteger(point) || point <= 0 || point > 0x10ffff || point >= 0xd800 && point <= 0xdfff) return '';
  try { return String.fromCodePoint(point); } catch { return ''; }
}
const decode = (value: string) => value
  .replace(/&#x([\da-f]+);/gi, (_, code: string) => entity(code, true))
  .replace(/&#(\d+);/g, (_, code: string) => entity(code))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;/gi, '"')
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/\s+/g, ' ').trim();
function attributes(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const match of raw.matchAll(/([:\w-]+)\s*=\s*(["'])(.*?)\2/g)) out[match[1].toLowerCase()] = decode(match[3]);
  return out;
}
function anchors(html: string): { attrs: Record<string, string>; text: string }[] {
  return [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map((match) => ({ attrs: attributes(match[1]), text: decode(match[2].replace(/<[^>]+>/g, ' ')) }));
}
function hasClass(attrs: Record<string, string>, name: string) { return (attrs.class ?? '').split(/\s+/).includes(name); }
function gradeValue(grade: number) { return grade >= 12 ? '17' : String(grade); }
function validGrade(grade: number) { return Number.isInteger(grade) && grade >= 1 && grade <= 13; }
function validLanguage(language: string): language is TextbookLanguage { return language === 'en' || language === 'si' || language === 'ta'; }

async function form(path: string, values: Record<string, string>, signal?: AbortSignal): Promise<string> {
  const controller = new AbortController();
  const end = () => controller.abort();
  const timer = setTimeout(end, 30_000);
  if (signal?.aborted) end();
  signal?.addEventListener('abort', end, { once: true });
  try {
    const response = await fetch(new URL(path, BASE), { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(values), signal: controller.signal });
    if (!response.ok) throw new Error(`The textbook service answered with error ${response.status}.`);
    return limitedText(response, 2_000_000, 'The textbook list');
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', end); }
}

export function booksFrom(html: string): { id: string; name: string }[] {
  return anchors(html).filter(({ attrs }) => hasClass(attrs, 'SelectSyllabuss') && /^\d+$/.test(attrs.bookid ?? '')).map(({ attrs, text }) => ({ id: attrs.bookid, name: attrs.bookname || text })).filter((book) => book.name);
}
export function pdfLinksFrom(html: string): string[] {
  return anchors(html).filter(({ attrs }) => hasClass(attrs, 'SelectChapter') && /\.pdf(?:$|[?#])/i.test(attrs.href ?? '')).map(({ attrs }) => new URL(attrs.href, BASE).href).filter((url, i, all) => all.indexOf(url) === i);
}
function matches(book: string, subject: string, subjectName = '') {
  if (!subject) return false;
  const kind = kindOf(subject);
  // The catalog must not turn an unknown/other subject or a mismatched display
  // name into permission to import a book for a different subject.
  if (subject === 'other' || kind.name === 'Another subject') return false;
  const expected = kind.name.toLowerCase();
  const supplied = subjectName.trim().toLowerCase();
  if (supplied && supplied !== expected) return false;
  const title = book.toLowerCase();
  const expression = kind.words;
  return !!expression?.test(title) || (EXTRA_WORDS[subject] ?? []).some((word) => title.includes(word)) || title.includes(expected);
}

/** List only books that match the student's subject, grade and medium. */
export async function listTextbooks(input: { grade: number; language: string; subject: string; subjectName?: string }, signal?: AbortSignal): Promise<TextbookChoice[]> {
  const language = input.language;
  if (!validGrade(input.grade) || !validLanguage(language)) throw new Error('Choose a valid grade and language.');
  const html = await form('SelectSyllabuss.php', { BookLanguage: LANGUAGE_VALUE[language], BookGrade: gradeValue(input.grade) }, signal);
  return booksFrom(html).filter((book) => matches(book.name, input.subject, input.subjectName)).slice(0, 20).map((book) => ({ ...book, grade: input.grade, language, subject: input.subject }));
}

async function limitedBytes(response: Response): Promise<Uint8Array> {
  const max = MAX_BOOK_MB * 1_048_576;
  const declared = Number(response.headers.get('content-length') ?? 0);
  if (declared > max) throw new Error('This textbook is too large to import.');
  if (!response.body) throw new Error('The textbook had no data.');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.length;
      if (total > max) throw new Error('This textbook is too large to import.');
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
  return bytes;
}

/** Download one official PDF and turn its pages into the same chapters used for uploaded books. */
export async function importTextbook(input: { grade: number; language: string; bookId: string; subject: string; subjectName?: string }, signal?: AbortSignal): Promise<ImportedTextbook> {
  if (!/^\d{1,20}$/.test(input.bookId)) throw new Error('Choose a textbook from the list.');
  const choices = await listTextbooks(input, signal);
  const choice = choices.find((book) => book.id === input.bookId);
  if (!choice) throw new Error('That book does not match this subject and grade.');
  const html = await form('SelectChapter.php', { bookId: choice.id, BookGrade: gradeValue(choice.grade), BookLanguageView: ` ${LANGUAGE_NAME[choice.language]}`, bookName: choice.name }, signal);
  const links = pdfLinksFrom(html);
  if (!links.length) throw new Error('The textbook service did not provide a PDF for this book.');
  const url = new URL(links[0]);
  const expectedPort = url.protocol === 'http:' ? '80' : '443';
  if (url.hostname !== HOST || (url.protocol !== 'http:' && url.protocol !== 'https:') || !url.pathname.startsWith('/Administrator/') || url.username || url.password || (url.port && url.port !== expectedPort)) throw new Error('The textbook address is not from the official publisher.');
  await publicUrl(url.href, { allowHttp: true });
  const controller = new AbortController();
  const end = () => controller.abort();
  const timer = setTimeout(end, 90_000);
  if (signal?.aborted) end();
  signal?.addEventListener('abort', end, { once: true });
  let response: Response;
  try {
    response = await fetch(url, { redirect: 'error', signal: controller.signal, headers: { accept: 'application/pdf' } });
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', end); }
  if (!response.ok) throw new Error(`The textbook PDF answered with error ${response.status}.`);
  if ((response.headers.get('content-type') ?? '').toLowerCase().includes('text/html')) throw new Error('The textbook address did not return a PDF.');
  const bytes = await limitedBytes(response);
  const size = bytes.length;
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') throw new Error('The downloaded file is not a PDF.');
  const { pages, marks } = await readPdfBytes(bytes);
  if (pages.join('').replace(/\s/g, '').length < 400) throw new Error('This textbook has no readable text. Try another book or upload its pages.');
  const { chapters: found, script } = chaptersOf(pages, marks);
  if (!found.length) throw new Error('No chapters could be read from this textbook.');
  // Keep the browser store bounded; the AI routes apply an even smaller context limit.
  let remaining = 2_000_000;
  const chapters = found.map((chapter) => ({ ...chapter, text: chapter.text.slice(0, remaining) })).filter((chapter) => { remaining -= chapter.text.length; return chapter.text.length > 200; });
  return { name: choice.name, size, pages: pages.length, script: script === 'old' ? 'si' : script, chapters, source: { title: choice.name, url: url.href, grade: choice.grade, language: choice.language, subject: choice.subject } };
}
