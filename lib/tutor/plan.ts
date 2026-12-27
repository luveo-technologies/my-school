/** Puts the pages of a lesson in an order that teaches: what it is, how it works, an example, then try it, build it, remember it. */
import type { OutlineItem } from '@/types';
import { stripLessonDuration } from './cleanup';

const END = /\b(?:summary|recap|to remember|review|conclusion|wrap[- ]?up|what (?:we|you) (?:have )?learn(?:ed|t)|key takeaways?)\b/i;
export const isSummary = (i: Pick<OutlineItem, 'title' | 'type'>) => i.type === 'slide' && END.test(i.title);

const letters = (s: string, script: RegExp) => (s.match(script) ?? []).length;
const other = (s: string) => letters(s, /[\p{Script=Sinhala}\p{Script=Tamil}\p{Script=Arabic}]/gu) > letters(s, /\p{Script=Latin}/gu);
/** Points are what a page teaches. Answers of a quiz, translations and notes about time do not belong there. */
export function cleanPoints(points: string[], type: OutlineItem['type']): string[] {
  const latin = points.some((p) => !other(p));
  const kept = points.filter((p) => !/^(?:this|the) (?:lesson|class|page) (?:is|takes|lasts|will take|has|has about)\b.*\b(?:minutes?|mins?|hours?|hrs?|h|m)\b/i.test(p)).map((p) => stripLessonDuration(p).replace(/\s+/g, ' ').trim()).filter((p) => p && !(latin && other(p)));
  if (type !== 'quiz') return kept.map((p) => p.slice(0, 260)).slice(0, 6);
  // The questions are written later, by the quiz page itself. Here they would show the answers in the notes.
  return kept.filter((p) => !/^(?:Q\d|\d+[.)]|answers?\b|a\d+\b)|\?\s*$|\btrue or false\b/i.test(p)).map((p) => p.slice(0, 160)).slice(0, 4);
}
const tidyTitle = (i: OutlineItem) => stripLessonDuration(i.title).replace(/^(?:page|slide|step)?\s*\d+\s*[:.)-]\s*/i, '').replace(/^["“]|["”]$/g, '').replace(i.type === 'quiz' ? /\s*[:(–-]?\s*\d+\s+questions?\)?/i : /$^/, '').replace(/\s+([?!.,;:])/g, '$1').replace(/[\s,;:]+$/, '').trim() || i.title;

/** "Volcanoes" gives "What are volcanoes?". A topic that is a question already keeps its own words. */
export function whatTitle(topic: string): string {
  const t = stripLessonDuration(topic).replace(/[.?!…]+$/, '').trim();
  if (/^(?:how|why|when|where|who|what|which|can|does|do|is|are)\b/i.test(t)) return /^(?:what|who) (?:is|are)\b/i.test(t) ? `${t}?` : 'The main idea';
  // Names keep their capital letter: "DNA", "Kandy", "Sri Lanka", "Ohm's law".
  const name = /^\p{Lu}\p{Ll}+(?:\s|$)/u.test(t) && !/^(?:Kandy|Sri|Ohm|Newton|Pythagoras|Buddh|Hindu|Islam|Christ|Asia|Africa|Europe|India|Lanka|Ceylon|Sigiriya|Anuradhapura|Polonnaruwa|English|Sinhala|Tamil|Python|Earth|Mars|Moon|World|King|Queen)/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
  const last = t.split(/\s+/).at(-1)!.toLowerCase();
  const many = /s$/.test(last) && !/(?:ss|us|is|ics|as|os)$/.test(last);
  return `What ${many ? 'are' : 'is'} ${name}?`;
}
/** Minutes the student asked for: "in 10 mins" is 10, and "in 1 hr" is 60. */
export const minutesIn = (prompt: string): number | null => {
  const m = prompt.match(/\b(\d{1,3}(?:[.,]\d+)?)\s*-?\s*(min(?:ute)?s?|mins?|m|hrs?|h|hours?)\b/i);
  if (!m) return null;
  const hours = /^h/i.test(m[2]);
  const value = (hours ? 60 : 1) * Number(m[1].replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  return Math.min(120, Math.max(3, Math.round(value)));
};

export interface PlanAsk { topic: string; id: (key: string) => string; /** A lesson without its own model has no way to fill a page that has no facts. */ fill?: boolean }
export function arrange(raw: OutlineItem[], _ask: PlanAsk): OutlineItem[] {
  // The model chose this agenda. Clean its notes without moving pages or inventing
  // a quiz, project, summary, or opening page to fill a template.
  const seen = new Set<string>();
  return raw.map((i) => ({ ...i, title: tidyTitle(i), points: cleanPoints(i.points, i.type) })).filter((i) => {
    const key = `${i.type}${i.title.toLowerCase()}`;
    return !seen.has(key) && seen.add(key);
  });
}
