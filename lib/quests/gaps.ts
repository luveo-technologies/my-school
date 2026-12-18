/** Sentences with one word taken out, in any language. The English makers know word forms; this one only counts words. */
import { seeded, shuffled } from '@/lib/math/generators';

const WORD = /[\p{L}\p{M}\u200c\u200d]+/gu;
const splitLines = (text: string) => text.split(/\n|(?<=[.!?।])\s+/).map((l) => l.replace(/^==.*==$/, '').trim()).filter((l) => l.length > 35 && l.length < 260 && !/[=+×÷<>]/.test(l) && (l.match(/\d/g) ?? []).length < 6 && !/[?？]$/.test(l));
/** True when the text is mostly not in Latin letters. */
export const gapWords = (text: string): boolean => { const part = text.slice(0, 4000); return (part.match(/[\u0B80-\u0DFF\u0600-\u06FF]/g) ?? []).length > (part.match(/[a-z]/gi) ?? []).length; };
export interface Gap { full: string; line: string; answer: string; others: string[] }

export function linesOf(text: string, seed: number, count: number): Gap[] {
  const rand = seeded(seed + 1);
  const seen = new Map<string, number>();
  for (const w of text.match(WORD) ?? []) if (w.length > 4) seen.set(w, (seen.get(w) ?? 0) + 1);
  // Words that come back in the chapter are its subject. The most common ones are only grammar.
  const top = [...seen].sort((a, b) => b[1] - a[1]);
  const good = new Set(top.filter(([, n], i) => n > 1 && i > top.length * 0.01).map(([w]) => w));
  const used = new Set<string>();
  // Wrong choices take turns, or the same three words come back in every question.
  const shown = new Map<string, number>();
  const out: Gap[] = [];
  for (const full of shuffled(rand, splitLines(text))) {
    if (out.length >= count) break;
    const inside = [...new Set(full.match(WORD) ?? [])].filter((w) => good.has(w) && !used.has(w) && full.split(w).length === 2);
    const answer = inside.sort((a, b) => b.length - a.length)[0];
    if (!answer) continue;
    const others = shuffled(rand, [...good].filter((w) => w !== answer && !full.includes(w) && w.slice(0, 4) !== answer.slice(0, 4))).sort((a, b) => (shown.get(a) ?? 0) * 3 + Math.abs(a.length - answer.length) - (shown.get(b) ?? 0) * 3 - Math.abs(b.length - answer.length)).filter((w, i, l) => l.findIndex((x) => x.slice(0, 4) === w.slice(0, 4)) === i).slice(0, 4);
    if (others.length < 3) continue;
    used.add(answer);
    for (const w of others) shown.set(w, (shown.get(w) ?? 0) + 1);
    out.push({ full, line: full.replace(answer, '______'), answer, others });
  }
  return out;
}
