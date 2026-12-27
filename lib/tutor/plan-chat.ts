/** The small chat next to a lesson plan: it adds, changes, moves and removes pages. */
import type { OutlineItem } from '@/types';
import { isSummary } from './plan';
import { linesFrom } from '@/lib/ai/web';

export interface PlanChange {
  say: string;
  add: ({ after?: number } & Pick<OutlineItem, 'title' | 'type' | 'points' | 'want'>)[];
  change: { page: number; title?: string; points?: string[]; type?: OutlineItem['type']; want?: OutlineItem['want'] }[];
  remove: number[];
  move: { page: number; to: number }[];
}
/** Page numbers are the ones the student sees now, so removing and moving come last. */
export function applyChange(items: OutlineItem[], c: PlanChange, id: () => string): OutlineItem[] {
  let next = items.map((item, i): OutlineItem => {
    const p = c.change.find((x) => x.page === i + 1);
    if (!p) return item;
    // A page that was changed is no longer the ready-made one, so its recipe goes.
    return { id: item.id, title: p.title || item.title, type: p.type ?? item.type, points: p.points?.length ? p.points : item.points, ...(p.type ? (p.want ? { want: p.want } : {}) : item.want ? { want: item.want } : {}) };
  });
  const at = (n: number) => items[n - 1]?.id;
  for (const m of c.move) {
    const moving = next.find((i) => i.id === at(m.page));
    if (!moving) continue;
    next = next.filter((i) => i !== moving);
    next.splice(Math.min(next.length, Math.max(0, m.to - 1)), 0, moving);
  }
  for (const a of c.add) {
    const { after, ...page } = a;
    const item: OutlineItem = { ...page, id: id() };
    const before = after === undefined ? undefined : at(after);
    // Without a place, a new page goes in front of the last quiz, the project and the summary.
    let to = before ? next.findIndex((i) => i.id === before) + 1 : after === 0 ? 0 : next.findIndex((_, k) => k > 0 && next.slice(k).every((x) => x.type !== 'slide' || isSummary(x)));
    if (to < 0) to = next.length;
    next.splice(to, 0, item);
  }
  const gone = new Set(c.remove.map(at));
  const left = next.filter((i) => !gone.has(i.id));
  return left.length ? left : next;
}

const NUMBER = /\b(?:page|slide|number|no\.?|#)\s*(\d{1,2})\b/gi;
const KINDS: [RegExp, Pick<OutlineItem, 'type' | 'want'>, string][] = [
  [/\bgames?\b|සෙල්ලම|ක්‍රීඩා/i, { type: 'interactive', want: 'game' }, 'Game'],
  [/\bsimulations?\b|\bexperiments?\b/i, { type: 'interactive', want: 'simulation' }, 'Simulation'],
  [/\bquiz(?:zes)?\b|\bquestions?\b|\btest\b|ප්‍රශ්න/i, { type: 'quiz' }, 'Quiz'],
  [/\bprojects?\b|ව්‍යාපෘති/i, { type: 'pbl' }, 'Project'],
];
const aboutOf = (text: string) => text.match(/\b(?:about|on|for|of|explaining|that explains|with|showing)\s+(.{3,90}?)[.!?]*$/i)?.[1]?.replace(/^(?:the |a |an )?(?:page|slide)\s*\d+$/i, '').trim() ?? '';
/** Reads a wish without a model. It understands adding, removing, moving and renaming. */
export function planWish(text: string, items: OutlineItem[], topic: string, web = '', asked = ''): PlanChange {
  const out: PlanChange = { say: '', add: [], change: [], remove: [], move: [] };
  const edit = /\b(?:add|remove|delete|drop|move|rename|call|change|replace|make|show|find|search)\b|අයින්|මකන්න|එකතු|වෙනස්/i.test(text);
  if (web && !edit) {
    const found = linesFrom(web, asked || text);
    out.say = found.length ? `This is what I found on the web.\n${found.map((line) => `${line.text} (${line.host})`).join('\n')}` : 'I found websites about this, but no clear answer in them. Open them and read more.';
    return out;
  }
  const pages = [...text.matchAll(NUMBER)].map((m) => +m[1]).filter((n) => n >= 1 && n <= items.length);
  const named = KINDS.find(([re]) => re.test(text));
  const first = (s: string) => s[0].toUpperCase() + s.slice(1);
  if (/\b(?:remove|delete|drop|without|take out|no more)\b|අයින්|මකන්න/i.test(text)) {
    out.remove = pages.length ? pages : named ? items.flatMap((i, k) => (i.type === named[1].type && (!named[1].want || i.want === named[1].want) ? [k + 1] : [])) : [];
    out.say = out.remove.length ? 'Done. I took it out.' : 'Which page should go? Tell me its number, like “remove page 3”.';
    return out;
  }
  const to = text.match(/\b(?:to|before|after)\s+(?:page\s*)?(\d{1,2})\b/i);
  if (/\bmove\b/i.test(text) && pages.length && to) {
    out.move = [{ page: pages[0], to: Math.min(items.length, +to[1] + (/after/i.test(to[0]) && pages[0] > +to[1] ? 1 : 0)) }];
    out.say = 'Done. I moved it.';
    return out;
  }
  const name = text.match(/\b(?:rename|call)\b.*?\b(?:to|as|it)\s+["“]?(.{2,80}?)["”]?[.!]*$/i);
  if (name && pages.length) { out.change = [{ page: pages[0], title: first(name[1]) }]; out.say = 'Done. It has a new name.'; return out; }
  const about = aboutOf(text) || (named ? topic : text.replace(/^(?:please |can you |could you |i want |i need |add |make |give me |show me |one |two |some |a few |more |another |a |an |new |page |slide )+/i, '').replace(/[.!?]+$/, '').trim());
  if (/\bexamples?\b/i.test(text) && !named) { out.add = [{ title: about.length > 3 && !/^examples?$/i.test(about) ? `Example: ${about}` : 'One more example', type: 'slide', points: [], ...(pages.length ? { after: pages[0] } : {}) }]; }
  else if (named) out.add = [{ title: named[2] === 'Quiz' ? (about === topic ? 'Another check' : `Check: ${about}`) : `${named[2]}: ${about}`, ...named[1], points: about ? [about] : [], ...(pages.length ? { after: pages[0] } : {}) }];
  else if (about.length > 2) out.add = [{ title: first(about.slice(0, 80)), type: 'slide', points: [], ...(pages.length ? { after: pages[0] } : {}) }];
  out.say = out.add.length ? `I added “${out.add[0].title}”. You can move it or change its name.` : 'Tell me what is missing. For example: “add a page about the roots” or “remove page 3”.';
  return out;
}
