/** Turns the pages of a school book into chapters with clean text. Works on the text that a PDF gives, without a model. */
import type { BookChapter } from '@/types';
import { fromOldFont, scriptOf } from './sinhala';

export interface Bookmark { title: string; page: number }
interface Entry { n: number; title: string; at: number }

const letters = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** "2. Eye and Ear 16", and nothing like "2.1 Structure". */
const ENTRY = /^\s*(\d{1,2})\s*[.)]?\s+([^\d\s].{1,90}?)[\s.·…_-]*\s(\d{1,3})\s*$/;

/** The list of chapters at the front of the book: numbers that go up by one, and pages that go up. */
function contents(pages: string[]): Entry[] {
  let best: Entry[] = [];
  for (let from = 0; from < Math.min(30, pages.length); from++) {
    const found: Entry[] = [];
    for (let i = from; i < Math.min(from + 5, pages.length); i++) {
      let hits = 0;
      // A long title can continue on the next line.
      const lines = pages[i].split('\n').flatMap((l, k, all) => (/^\s*\d{1,2}\s*[.)]\s+\D+$/.test(l) && /\s\d{1,3}\s*$/.test(all[k + 1] ?? '') && !/^\s*\d/.test(all[k + 1]) ? [`${l.trim()} ${all[k + 1].trim()}`] : [l]));
      for (const line of lines) {
        const m = line.match(ENTRY);
        if (!m) continue;
        const [n, at, last] = [+m[1], +m[3], found.at(-1)];
        if (last ? n === last.n + 1 && at >= last.at : n < 40) { found.push({ n, title: m[2].replace(/\s+/g, ' ').trim(), at }); hits++; }
      }
      if (!hits) break;
    }
    if (found.length > best.length) best = found;
  }
  return best.length > 2 ? best : [];
}
/** Page 1 of the book is not page 1 of the file. The right distance is where the most chapters begin with their own name. */
function offsetOf(pages: string[], list: Entry[]): number {
  const flat = pages.map(letters);
  let best = { shift: 0, score: -1 };
  for (let shift = -list[0].at; shift < 45; shift++) {
    let score = 0;
    for (const { title, at } of list) {
      const name = letters(title);
      const i = at - 1 + shift;
      if (!flat[i] || !name) continue;
      if (flat[i].includes(name)) score += flat[i - 1]?.includes(name) ? 1 : 3;
      else if (flat[i + 1]?.includes(name)) score += 0.5;
    }
    if (score > best.score) best = { shift, score };
  }
  return best.score > 0 ? best.shift : 0;
}

const HEADING = /^\d{1,2}\s?\.\s?\d{1,2}(?:\s?\.\s?\d{1,2})?\s+\S.{2,90}$/;
/** In many school books the bullet is a letter of a picture font. */
const BULLET = /^\s*(?:[²³•▪●◦*–»]\s*(?=\p{L})|y\s+(?=\p{Lu}))/u;
/** Lines that repeat on many pages, such as the name of the book at the top. */
function repeated(pages: string[]): Set<string> {
  const seen = new Map<string, number>();
  for (const p of pages) for (const l of new Set(p.split('\n').filter((_, i, a) => i < 3 || i > a.length - 4).map((x) => letters(x).replace(/\d+/g, '')))) if (l.length > 3) seen.set(l, (seen.get(l) ?? 0) + 1);
  return new Set([...seen].filter(([, n]) => n > 2).map(([l]) => l));
}
/** Joins the short lines of a page into sentences, and marks small headings as "== 2.1 … ==". */
export function cleanText(pages: string[], skip: Set<string> = new Set()): string {
  const out: string[] = [];
  let open = '';
  const flush = () => { if (open.trim()) out.push(open.trim()); open = ''; };
  for (const page of pages) {
    const lines = page.split('\n');
    lines.forEach((raw, i) => {
      const line = raw.replace(/[ \t\u00a0]+/g, ' ').trim();
      if (!line || /^[\divxlc]{1,4}$/i.test(line) || /^for free distribution/i.test(line)) return;
      if ((i < 3 || i > lines.length - 4) && skip.has(letters(line).replace(/\d+/g, ''))) return;
      if (/^(figure|fig\.|table|රූපය|වගුව|படம்)\s*\d/i.test(line) && line.length < 110) return flush();
      if (HEADING.test(line) && !/[.!?]$/.test(line)) { flush(); out.push(`== ${line} ==`); return; }
      if (BULLET.test(line)) { flush(); open = line.replace(BULLET, ''); return; }
      open = open.endsWith('-') && /^\p{Ll}/u.test(line) ? open.slice(0, -1) + line : `${open} ${line}`;
      if (/[.!?:]["”’)]?$/.test(line)) flush();
    });
    // A sentence can go on over the page.
  }
  flush();
  return out.join('\n');
}

const PIECE = 14_000;
/** Chapters from the list at the front, from the bookmarks of the file, from "Chapter 3" headings, or else equal parts. */
export function chaptersOf(raw: string[], marks: Bookmark[] = []): { chapters: BookChapter[]; script: ReturnType<typeof scriptOf> } {
  const all = raw.join('\n');
  let script = scriptOf(all);
  const pages = script === 'old' ? raw.map(fromOldFont) : raw;
  if (script === 'old') script = 'si';
  const skip = repeated(pages);
  let starts: { title: string; i: number }[] = [];
  const list = contents(pages);
  if (list.length) {
    const shift = offsetOf(pages, list);
    starts = list.map((e) => ({ title: e.title, i: e.at - 1 + shift }));
  }
  if (starts.length < 3 && marks.length > 2) starts = marks.map((m) => ({ title: m.title, i: m.page }));
  if (starts.length < 3) {
    const heads = pages.flatMap((p, i) => { const m = p.split('\n').slice(0, 6).join(' ').match(/\b(?:chapter|unit|lesson)\s+(\d{1,2})\b[\s:.–-]*([^\n.]{0,70})/i); return m ? [{ n: +m[1], title: (m[2].trim() || `${m[0].trim()}`).slice(0, 70), i }] : []; });
    const first = heads.filter((h, k) => heads.findIndex((x) => x.n === h.n) === k);
    if (first.length > 2) starts = first;
  }
  starts = starts.filter((s, k, l) => s.i >= 0 && s.i < pages.length && (!k || s.i >= l[k - 1].i));
  if (starts.length < 2) {
    // No chapters found: parts of about the same length, each with the pages in its name.
    starts = [];
    let size = PIECE;
    pages.forEach((p, i) => { if (size >= PIECE && p.trim().length > 80) { starts.push({ title: '', i }); size = 0; } size += p.length; });
  }
  const chapters = starts.map(({ title, i }, k) => {
    const end = Math.max(i + 1, starts[k + 1]?.i ?? pages.length);
    // The big number of the chapter often sticks to its name.
    const text = cleanText(pages.slice(i, end), skip);
    return { title: title || `${i + 1}–${end}`, page: i + 1, text: title ? text.replace(new RegExp(`^\\d{0,2}${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}\\s?\\d{0,2}\\s*`, 'gim'), '').trim() : text };
  }).filter((c) => c.text.length > 200);
  return { chapters, script };
}
