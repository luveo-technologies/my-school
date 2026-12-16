/** Takes the sentences out of a school book that say something true about the subject, and leaves the instructions behind. */
import { sentences } from '@/lib/tutor/general';

const TASK = /^(let us|let's|do |draw|write|fix|light the|measure|observe|place|put|take|find|prepare|discuss|complete|copy|name |list |state|explain|describe|identify|recall|study|consider|look|see |calculate|solve|try|think|try to|you will|you need|you can|you may|you have|you know|method|activity|assignment|exercise|answer|example|question|suppose|now |note|collect|engage|refer|according to the (figure|table)|as shown|fill|use |using |mark |cut |select|choose|repeat|keep |add |connect|show that|read |close |move |remove |following |when you |if you |reddening)/i;
const POINTS = /\b(figure|fig\.|table \d|activity|assignment|exercise|chapter|textbook|note ?book|in this (lesson|page|figure|activity)|given (above|below)|shown (above|below|in)|following (table|figure|questions?)|above (table|figure|diagram)|grade \d|on the screen|student about|your (left|right|hand|book))\b/i;
const SHAPE = /\b(is|are|was|were|has|have|had|can|cannot|may|must|consists?|contains?|causes?|helps?|makes?|gives?|produces?|carr(?:y|ies)|protects?|controls?|depends?|becomes?|became|increases?|decreases?|forms?|formed|flows?|moves?|acts?|occurs?|lives?|grows?|called|known|began|built|led|started|established|introduced|ruled|provides?|converts?|absorbs?|supplies)\b/i;
/** Lines that lean on the one before, or are cut out of a list. */
const LOOSE = /^(but|so|and|or|also|then|here|thus|hence|therefore|however|e\.g\.|i\.e\.|etc|for example|for instance|for extra|extra knowledge|in addition|on the other hand|because of (this|that)|due to (this|that)|as a result|after that|other than|this|these|those|that|such|since (this|these|those)|it (is|was|has|can|may)|they (are|were|have|can))\b/i;
/** A label of a table or a picture that has run into the sentence: "Focal length The point that …" and "Powdery mildew disease Powdery mildew is …". */
const LABEL = /^(?:[\p{L}-]+\s+){1,5}?(?=(?:A|An|The|It|In|If|When|There|Some|Many|Most|All)\s+\p{Ll})/u;
const TWICE = /^(\p{Lu}\S+(?:\s\S+){0,2})\s(?:\S+\s){0,2}(?=\1\s)/u;
/** Two lines in one, or a line that ends in the number of the next one. */
const BROKEN = /[.]\s+\p{Ll}|[\p{L},]\s(?:The|An|In|It|This|These|When)\s\p{Ll}|(?:,|\s)\s*[\da-z][.]$|e\.g\.|(?:\p{Lu}{4,}\s){2}|\bth(?:is|ese) (?:disease|defect|method|organ|process|reason|substance)s?\b/u;
/** A line of a list that says what something does, but not what. */
const NO_SUBJECT = /^(helps?|carries|causes|contains|makes|gives|protects|controls|produces|has|is|are|can|provides|supplies|happens|occurs|get the|be )\b/i;
/** Bullets and numbers of a printed page. */
const tidy = (s: string) => s.replace(/^(?:[²³¹•◊▪■►*–-]|y(?=\s+\p{Lu})|\(?[ivx]{1,4}\)|\(?[a-d1-9]\))\s*/u, '').replace(/\s+([,.;])/g, '$1').replace(LABEL, '').replace(TWICE, '').trim();
export const isFact = (s: string) => /^[\p{Lu}\d"“‘(]/u.test(s) && !LOOSE.test(s) && !BROKEN.test(s) && !NO_SUBJECT.test(s) && s.length < 260 && !TASK.test(s) && !POINTS.test(s) && SHAPE.test(s) && !/[?]$/.test(s) && !/:-|•/.test(s) && !/\s(?:is|are|the|and|or|of|to|with|a)[.]$/.test(s);

/** The same text with its "== heading ==" lines, but only the facts. */
export function factsIn(text: string): string {
  const parts: { head: string; lines: string[] }[] = [{ head: '', lines: [] }];
  for (const line of text.split('\n')) {
    const head = line.match(/^(={2,5})\s*(.+?)\s*\1$/);
    if (head) { parts.push({ head: line, lines: [] }); continue; }
    // "Key words" lines are "word: meaning", and stay as they are.
    if (/^== Key words ==$/i.test(parts.at(-1)!.head)) { parts.at(-1)!.lines.push(line); continue; }
    const good = sentences(line).map(tidy).filter(isFact);
    if (good.length) parts.at(-1)!.lines.push(good.join(' '));
  }
  return parts.filter((p) => p.lines.length).map((p) => [p.head, ...p.lines].filter(Boolean).join('\n')).join('\n');
}
/** The parts of a text with their facts: { title, facts }. Headings lose their numbers. */
export function sectionsOf(text: string, title: string): { title: string; facts: string[] }[] {
  const out: { title: string; facts: string[] }[] = [{ title, facts: [] }];
  for (const line of factsIn(text).split('\n')) {
    const head = line.match(/^(={2,5})\s*(.+?)\s*\1$/);
    if (head) { if (!/^key words$/i.test(head[2])) out.push({ title: head[2].replace(/^[\d.\s]+/, '').trim() || title, facts: [] }); continue; }
    out.at(-1)!.facts.push(...sentences(line));
  }
  return out.filter((p) => p.facts.length > 1);
}
