/** Answers for the project mentor and the study chat when no AI model is connected. */
import type { Turn } from '@/types';
import { guessTopic } from '@/lib/content/topics';
import { findTerm, TERM_PATTERN } from '@/lib/content/glossary';
import { mainPoints, sentences, wordsIn } from './general';
import { linesFrom } from '@/lib/ai/web';
import { builtInReply, type ReplyContext } from './reply';

export interface HelpContext extends ReplyContext {
  mode: 'class' | 'study' | 'mentor';
  material?: string;
  /** What web pages said, when the student asked for a web search. */
  web?: string;
  /** What was searched for. A question like "Where was it played?" says too little by itself. */
  asked?: string;
}
export const ERROR_MARK = 'LAST ERROR:';
const ERRORS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/(\S+) is not defined/, (m) => `The computer does not know the name “${m[1]}”. Check the spelling, and check that you made it with let or const before you use it.`],
  [/Unexpected (?:token|identifier|end)/, () => 'Something is typed wrongly near that line. Count the brackets: every ( and { needs a partner. Then look for a missing comma or quote.'],
  [/Cannot (?:read|set) propert/, () => 'The code looks for something on the page and does not find it. Compare the id in script.js with the id in index.html, letter by letter.'],
  [/is not a function/, () => 'You put brackets after something that is not a function. Check the name, and check for a missing * between a number and a bracket.'],
  [/too long|stack/i, () => 'A loop never stops. What has to change each time round so that the condition becomes false?'],
  [/constant variable/, () => 'You are changing something made with const. If it has to change, make it with let.'],
];
function mentorReply({ text, points, turn, material = '' }: HelpContext): Turn[] {
  const error = material.split(ERROR_MARK)[1]?.trim();
  if (error && !/plan|start|next/i.test(text)) {
    const known = ERRORS.map(([re, say]) => { const m = error.match(re); return m && say(m); }).find(Boolean);
    return [{ role: 'teacher', text: `The console says: ${error}\n${known ?? 'Read the line number, go to that line, and check the line above it too.'}` }];
  }
  if (!points.length) return [{ role: 'teacher', text: 'Every check passes. Before you finish, try a strange value: zero, a negative number, or nothing at all. Does the page still make sense?' }];
  return [{ role: 'teacher', text: points[Math.min(turn, points.length - 1)] }];
}
const COMMON = new Set('about after also and any are because been before but can could did does each for from had has have how into its just like more most not now off one only other our out over she should some than that the their them then there these they this those what when where which who why will with would you your explain tell show find file note notes page please'.split(' '));
const words = (t: string) => (t.toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) ?? []).filter((w) => !COMMON.has(w)).map((w) => w.replace(/(ies|es|s|ing|ed)$/, ''));
/** Finds the lines in the student's own files that match the question best. */
function fromFiles(text: string, material: string, lesson = false): Turn[] | null {
  const want = new Set(words(text));
  if (!want.size) return null;
  let file = '';
  const found = material.split(/\n+|(?<=[.!?])\s+(?=[A-Z\u0D80-\u0DFF])/).flatMap((line) => {
    const name = line.match(/^# (.+)$/);
    if (name) { file = name[1]; return []; }
    const hits = new Set(words(line).filter((w) => want.has(w))).size;
    return hits && line.trim().length > 12 && !line.startsWith('==') ? [{ file, line: line.trim().slice(0, 320), score: hits / want.size - line.length / 5000 }] : [];
  }).sort((a, b) => b.score - a.score).slice(0, 2);
  if (!found.length || found[0].score < 0.3) return null;
  if (lesson) return [{ role: 'teacher', text: `${found.map((f) => f.line).join(' ')} That is from “${found[0].file}”.` }];
  return [{ role: 'teacher', text: `This is what I found in your files.\n${found.map((f) => `“${f.line}” (${f.file})`).join('\n')}` }];
}
const ALL_WORDS = /key ?words?|new words|important words|vocabulary/i;
const ALL_POINTS = /main (idea|point)|summar|in short|sum (it|this) up|^explain (it|this)( simply| in simple words)?[.!?]*$|what (is|are) (it|this|these|they) about/i;
/** A question about the whole lesson or file, not about one thing in it. */
const aboutWhole = (text: string) => ALL_WORDS.test(text) || ALL_POINTS.test(text);
function wholeReply(text: string, material: string): Turn[] | null {
  if (ALL_WORDS.test(text)) {
    const found = [...wordsIn(material).map((w) => `${w.word}: ${w.meaning}`), ...new Set((material.match(TERM_PATTERN) ?? []).map((w) => findTerm(w)).filter((x) => !!x).map((x) => `${x.en}: ${x.meaning}`))].slice(0, 6);
    return [{ role: 'teacher', text: found.length ? `These words matter most here.\n${found.join('\n')}` : 'I found no words with a meaning in it. Ask me about one word, and I will look it up.' }];
  }
  if (!ALL_POINTS.test(text)) return null;
  const parts = mainPoints(material, 4);
  // Maths lessons are short lines, not sentences.
  const points = parts.length > 1 ? parts : [...new Set(material.split('\n').map((l) => l.trim()).filter((l) => l.length > 24 && !/^(#|==)/.test(l)))].slice(0, 4);
  return points.length ? [{ role: 'teacher', text: `This is what it is about.\n${points.join('\n')}` }] : null;
}
/** Is this someone's working? The question is on the first line, and nearly every line under it is a line of maths. */
export function isWorking(text: string): boolean {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const maths = lines.filter((l) => /[=<>≤≥]/.test(l) && /\d/.test(l) && l.split(/\s+/).filter((w) => /^\p{L}{4,}$/u.test(w)).length < 3);
  return lines.length > 2 && maths.length >= lines.length - 1;
}
/** A question about a subject the app has no notes on, and that the lesson or the files do not answer. */
/** One sentence from each website, with the name of the website. */
export function webReply({ text, web = '', asked, mode }: HelpContext): Turn[] {
  const found = linesFrom(web, asked || text, mode === 'mentor' ? 1 : 3);
  const intro = mode === 'mentor' ? 'I found one web fact to help you choose the next small step. Try it yourself first.\n' : 'This is what I found on the web.\n';
  return [{ role: 'teacher', text: found.length ? `${intro}${found.map((f) => `${f.text} (${f.host})`).join('\n')}` : mode === 'mentor' ? 'I found websites about this, but no clear hint. Open them and choose the next small step yourself.' : 'I found websites about this, but no clear answer in them. Open them and read more.' }];
}
export const wantsFact = (ask: HelpContext) => !ask.web && ask.mode !== 'mentor' && ask.topic === 'other' && guessTopic(ask.text) === 'other' && /\?|^(what|who|when|where|why|how|explain|tell|describe)\b/i.test(ask.text.trim()) && words(ask.text).length > 0 && !(ask.material && aboutWhole(ask.text)) && !fromFiles(ask.text, ask.material ?? '');
export const factReply = (fact: { title: string; text: string }): Turn[] => [{ role: 'teacher', text: `${sentences(fact.text).slice(0, 3).join(' ') || fact.text.slice(0, 300)} This is from Wikipedia, “${fact.title}”.` }];
export function localReply(ask: HelpContext): Turn[] {
  // A requested web search is useful even when no AI model is connected.
  if (ask.web) return webReply(ask);
  if (ask.mode === 'mentor') return mentorReply(ask);
  if (ask.mode === 'study') {
    const answer = ask.material ? wholeReply(ask.text, ask.material) ?? fromFiles(ask.text, ask.material) : null;
    return answer ?? builtInReply(ask).filter((t) => t.role === 'teacher' || t.role === 'assistant').map((t) => ({ ...t, role: 'teacher' }));
  }
  return (ask.topic === 'other' && guessTopic(ask.text) === 'other' && ask.material ? wholeReply(ask.text, ask.material) ?? fromFiles(ask.text, ask.material, true) : null) ?? builtInReply(ask);
}
