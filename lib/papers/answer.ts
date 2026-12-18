/** Turns what a model wrote into questions that fit the paper, and marks that fit the mark scheme. */
import type { AnswerPart, PaperMark, PaperPart, PaperQuestion } from '@/types';
import { verifyAnswer } from '@/lib/math-verify';
import { split } from './build';

/** The form of a model's answer. The schemas in `lib/ai/schemas.ts` make sure it has this shape. */
export interface RawQuestion { topic: string; skill: PaperQuestion['skill']; weak: boolean; prompt: string; options: string[]; right?: number; why: string; parts: { label: string; ask: string; marks: number; answer: string; points: { text: string; marks: number }[] }[] }
const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
const LABEL = /^\s*(?:\(?[a-eA-E1-5]\s*[).]\)?)\s+(?=\S)/;
const FIGURE = /\b(?:figure|diagram|graph|picture|image|map) (?:below|above|shown|given)|(?:below|following|given) (?:figure|diagram|picture|image|map)\b/i;

export function questionsFrom(raw: RawQuestion[], part: Pick<PaperPart, 'id' | 'kind' | 'marks' | 'options' | 'count'>, units: { title: string; weak?: boolean }[], key: string, maths: boolean): PaperQuestion[] {
  const known = new Map(units.map((u) => [plain(u.title), u]));
  return raw.flatMap((r, i): PaperQuestion[] => {
    const unit = known.get(plain(r.topic)) ?? units.find((u) => plain(r.topic) && (plain(u.title).includes(plain(r.topic)) || plain(r.topic).includes(plain(u.title)))) ?? units[i % units.length];
    const base = { id: `${part.id}-${key}-${i}`, topic: unit?.title ?? r.topic, skill: r.skill, ...(r.weak && units.some((u) => u.weak) ? { weak: true } : {}), prompt: r.prompt };
    // The student gets no pictures, so a question about one cannot be answered.
    if (FIGURE.test(r.prompt) || r.parts.some((p) => FIGURE.test(p.ask))) return [];
    if (part.kind === 'mcq') {
      if (!r.right || r.prompt.length < 5) return [];
      const lettered = r.options.every((o) => LABEL.test(o));
      const all = r.options.map((o) => (lettered ? o.replace(LABEL, '') : o).trim());
      const answer = all[r.right - 1];
      if (!answer || new Set(all.map((o) => o.toLowerCase())).size !== all.length) return [];
      const extra = all.length - part.options;
      const spare = all.filter((o) => o !== answer).slice(-Math.max(0, extra));
      const options = extra > 0 ? all.filter((o) => !spare.includes(o)) : all;
      if (options.length < 4) return [];
      if (maths && verifyAnswer(r.prompt, answer).status === 'check') return [];
      return [{ ...base, kind: 'mcq', options, right: options.indexOf(answer), why: r.why }];
    }
    if (!r.parts.length || r.parts.length > part.marks) return [];
    const share = split(part.marks, r.parts.map((p) => p.marks));
    const parts = r.parts.map((p, k): AnswerPart => {
      const marks = share[k];
      const list = (p.points.length ? p.points : [{ text: p.answer || p.ask, marks }]).slice(0, marks);
      const each = split(marks, list.map((x) => x.marks));
      return { id: `${base.id}${k}`, label: r.parts.length > 1 ? `(${'abcdefgh'[k]})` : '', ask: p.ask.replace(/^\s*\(?[a-h]\)\s+/i, ''), marks, answer: p.answer || list.map((x) => x.text).join(' '), points: list.map((x, n) => ({ text: x.text, marks: each[n] })) };
    });
    if (parts.some((p) => !p.answer.trim())) return [];
    return [{ ...base, kind: 'written', parts }];
  }).slice(0, part.count);
}
/** The marks of a written question: one number for each point of the mark scheme, never more than the point is worth. */
export function markFrom(parts: AnswerPart[], raw: { parts: { part: number; given: number[] }[]; good: string[]; fix: string[]; say: string }): PaperMark {
  let got = 0;
  const ticks = parts.flatMap((p, i) => {
    const given = raw.parts.find((x) => x.part === i + 1)?.given ?? [];
    return p.points.map((point, k) => { const n = Math.min(point.marks, Math.max(0, given[k] ?? 0)); got += n; return n * 2 >= point.marks && n > 0; });
  });
  return { got: Math.round(got * 2) / 2, by: 'ai', ticks, good: raw.good, fix: raw.fix.length ? raw.fix : raw.say ? [raw.say] : [] };
}
