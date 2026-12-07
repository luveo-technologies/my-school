/** Puts the pages of a lesson in an order that teaches: what it is, how it works, an example, then try it, build it, remember it. */
import type { OutlineItem } from '@/types';

const WHAT = /^(?:what|who) (?:is|are|was|were|does|do)\b|\b(?:definition|meaning) of\b|^(?:meet|introducing|introduction)\b/i;
const WHY = /^why\b|\b(?:importance|important|matters?|benefits?)\b|\b(?:real|daily|our) (?:life|lives)\b/i;
const END = /\b(?:summary|recap|to remember|review|conclusion|wrap[- ]?up|what (?:we|you) (?:have )?learn(?:ed|t)|key takeaways?)\b/i;
export const isSummary = (i: Pick<OutlineItem, 'title' | 'type'>) => i.type === 'slide' && END.test(i.title);

const letters = (s: string, script: RegExp) => (s.match(script) ?? []).length;
const other = (s: string) => letters(s, /[\p{Script=Sinhala}\p{Script=Tamil}\p{Script=Arabic}]/gu) > letters(s, /\p{Script=Latin}/gu);
/** Points are what a page teaches. Answers of a quiz, translations and notes about time do not belong there. */
export function cleanPoints(points: string[], type: OutlineItem['type']): string[] {
  const latin = points.some((p) => !other(p));
  const kept = points.map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => p && !(latin && other(p)) && !/^(?:this|the) (?:lesson|class) (?:is|takes|lasts|will take)\b.*\bminutes?\b/i.test(p));
  if (type !== 'quiz') return kept.map((p) => p.slice(0, 260)).slice(0, 6);
  // The questions are written later, by the quiz page itself. Here they would show the answers in the notes.
  return kept.filter((p) => !/^(?:Q\d|\d+[.)]|answers?\b|a\d+\b)|\?\s*$|\btrue or false\b/i.test(p)).map((p) => p.slice(0, 160)).slice(0, 4);
}
const tidyTitle = (i: OutlineItem) => i.title.replace(/^(?:page|slide|step)?\s*\d+\s*[:.)-]\s*/i, '').replace(/^["“]|["”]$/g, '').replace(i.type === 'quiz' ? /\s*[:(–-]?\s*\d+\s+questions?\)?/i : /$^/, '').trim() || i.title;

/** "Volcanoes" gives "What are volcanoes?". A topic that is a question already keeps its own words. */
export function whatTitle(topic: string): string {
  const t = topic.replace(/[.?!…]+$/, '').trim();
  if (/^(?:how|why|when|where|who|what|which|can|does|do|is|are)\b/i.test(t)) return /^(?:what|who) (?:is|are)\b/i.test(t) ? `${t}?` : 'The main idea';
  // Names keep their capital letter: "DNA", "Kandy", "Sri Lanka", "Ohm's law".
  const name = /^\p{Lu}\p{Ll}+(?:\s|$)/u.test(t) && !/^(?:Kandy|Sri|Ohm|Newton|Pythagoras|Buddh|Hindu|Islam|Christ|Asia|Africa|Europe|India|Lanka|Ceylon|Sigiriya|Anuradhapura|Polonnaruwa|English|Sinhala|Tamil|Python|Earth|Mars|Moon|World|King|Queen)/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
  const last = t.split(/\s+/).at(-1)!.toLowerCase();
  const many = /s$/.test(last) && !/(?:ss|us|is|ics|as|os)$/.test(last);
  return `What ${many ? 'are' : 'is'} ${name}?`;
}
/** Minutes the student asked for: "in 10 mins" is 10. */
export const minutesIn = (prompt: string): number | null => { const m = prompt.match(/\b(\d{1,3})\s*-?\s*(?:min(?:ute)?s?|mins)\b/i); return m ? Math.min(120, Math.max(3, +m[1])) : null; };

export interface PlanAsk { topic: string; id: (key: string) => string; /** A lesson without its own model has no way to fill a page that has no facts. */ fill?: boolean }
export function arrange(raw: OutlineItem[], { topic, id, fill }: PlanAsk): OutlineItem[] {
  const seen = new Set<string>();
  const items = raw.map((i) => ({ ...i, title: tidyTitle(i), points: cleanPoints(i.points, i.type) })).filter((i) => { const key = `${i.type}${i.title.toLowerCase()}`; return !seen.has(key) && seen.add(key); });
  const page = (key: string, title: string, type: OutlineItem['type'], points: string[] = []): OutlineItem => ({ id: id(key), title, type, points });
  const teach = items.filter((i) => !isSummary(i) && i.type !== 'pbl' && !(i.type === 'quiz'));
  const slides = teach.filter((i) => i.type === 'slide');
  const summary = items.findLast(isSummary) ?? (fill ? page('recap', 'What to remember', 'slide') : undefined);
  const project = items.find((i) => i.type === 'pbl') ?? (fill ? page('project', `Project: use what you learned`, 'pbl') : undefined);
  const quizzes = items.filter((i) => i.type === 'quiz');

  // The first page says what it is.
  const what = slides.find((i) => WHAT.test(i.title) && !/^what (?:does|do)\b.*\b(?:need|matter)/i.test(i.title)) ?? (fill ? page('what', whatTitle(topic), 'slide') : slides.find((i) => !WHY.test(i.title)) ?? slides[0]);
  const rest = teach.filter((i) => i !== what);
  // A page about why it matters makes sense after the student knows what it is and how it works.
  const why = rest.filter((i) => i.type === 'slide' && WHY.test(i.title) && !/\bworks?\b/i.test(i.title));
  const body = rest.filter((i) => !why.includes(i));
  if (fill) {
    const have = () => body.filter((i) => i.type === 'slide').length + why.length;
    const more: [string, string][] = [['how', 'How it works, step by step'], ['example', 'An example from daily life'], ['mistake', 'A mistake many people make']];
    for (const [key, title] of more) if (have() < 3) body.push(page(key, title, 'slide'));
  }
  // A small check in the middle keeps its place. The last quiz comes after everything that is taught.
  const last = quizzes.at(-1) ?? (fill ? page('quiz', 'Check yourself', 'quiz') : undefined);
  for (const q of quizzes.slice(0, -1)) {
    const before = items.slice(0, items.indexOf(q)).filter((i) => body.includes(i)).at(-1);
    body.splice(before ? body.indexOf(before) + 1 : body.length, 0, q);
  }
  return [what, ...body, ...why, last, project, summary].filter((i): i is OutlineItem => !!i);
}
