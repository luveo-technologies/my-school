/** Questions for a paper, made without a model: from a school book, a lesson, an article, or the app's own maths. */
import type { AnswerPart, PaperPart, PaperPoint, PaperQuestion, PaperWish, QuizQuestion, TopicId } from '@/types';
import { choicesFor, kindsOf, makeProblem, seeded, shuffled, type PracticeTopic, type Rng } from '@/lib/math/generators';
import { answerOf, linesOfSum, makeSum, sumKinds, sumQuestion } from '@/lib/math/sums';
import { stepText } from '@/lib/practice';
import { datesIn, makeQuestions, wordsIn } from '@/lib/tutor/general';
import { factsIn, sectionsOf } from '@/lib/quests/facts';
import { gapWords, linesOf } from '@/lib/quests/gaps';

/** One thing the paper can ask about. */
export interface Unit { title: string; text: string; maths?: PracticeTopic; /** The app can write sums for a chapter with this name. */ sums?: boolean; weak?: boolean; /** Questions that already exist: from the quiz of a lesson, or ones the student got wrong. */ ready?: QuizQuestion[] }
type Lang = PaperWish['language'];
const SAY = {
  en: { fill: 'Which word is missing?', say: (n: number, t: string) => `Write ${n} true ${n === 1 ? 'fact' : 'facts'} about “${t}”.`, what: (w: string) => `What is meant by “${w}”?`, name: (m: string) => `Name it: ${m}`, when: (e: string) => `In which year? ${e}`, word: 'Write the missing word.', explain: (t: string) => `Explain “${t}” in your own words.`, about: (t: string) => `This question is about “${t}”.`, use: 'Give one example from daily life, and say how it fits.', example: 'One real example that fits what you learned, with a reason.', find: 'Solve. Show every step.' },
  si: { fill: 'හිස්තැනට ගැළපෙන වචනය කුමක් ද?', say: (n: number, t: string) => `“${t}” පිළිබඳ නිවැරදි කරුණු ${n}ක් ලියන්න.`, what: (w: string) => `“${w}” යනු කුමක් ද?`, name: (m: string) => `නම් කරන්න: ${m}`, when: (e: string) => `කුමන වර්ෂයේ ද? ${e}`, word: 'හිස්තැනට ගැළපෙන වචනය ලියන්න.', explain: (t: string) => `“${t}” ඔබේ වචනවලින් පැහැදිලි කරන්න.`, about: (t: string) => `මෙම ප්‍රශ්නය “${t}” පිළිබඳව ය.`, use: 'එදිනෙදා ජීවිතයෙන් එක් උදාහරණයක් දී, එය ගැළපෙන්නේ කෙසේදැයි ලියන්න.', example: 'ඉගෙන ගත් දෙයට ගැළපෙන එක් සැබෑ උදාහරණයක්, හේතුව සමඟ.', find: 'විසඳන්න. සියලු පියවර දක්වන්න.' },
  ta: { fill: 'விடுபட்ட சொல் எது?', say: (n: number, t: string) => `“${t}” பற்றி ${n} சரியான உண்மைகளை எழுதுக.`, what: (w: string) => `“${w}” என்றால் என்ன?`, name: (m: string) => `பெயரிடுக: ${m}`, when: (e: string) => `எந்த ஆண்டில்? ${e}`, word: 'விடுபட்ட சொல்லை எழுதுக.', explain: (t: string) => `“${t}” என்பதை உங்கள் சொந்த சொற்களில் விளக்குக.`, about: (t: string) => `இந்த வினா “${t}” பற்றியது.`, use: 'அன்றாட வாழ்விலிருந்து ஓர் எடுத்துக்காட்டைத் தந்து, அது எவ்வாறு பொருந்துகிறது என்று எழுதுக.', example: 'கற்றதற்குப் பொருந்தும் ஓர் உண்மையான எடுத்துக்காட்டு, காரணத்துடன்.', find: 'தீர்க்க. எல்லாப் படிகளையும் காட்டுக.' },
} as const;

/** Whole numbers that add up to `total`, in the same shares as `weights`. Nobody gets nothing. */
export function split(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const out = weights.map((w) => Math.max(1, Math.floor((total * w) / sum)));
  let rest = total - out.reduce((a, b) => a + b, 0);
  for (let i = 0; rest > 0; i = (i + 1) % out.length) { out[i]++; rest--; }
  for (let i = out.length - 1; rest < 0 && out.some((x) => x > 1); i = (i || out.length) - 1) if (out[i] > 1) { out[i]--; rest++; }
  return out;
}
/** The answer key of a question of the app, as a multiple-choice question of a paper. */
function fromQuiz(q: QuizQuestion, topic: string, id: string, options: number, rand: Rng, weak?: boolean): PaperQuestion | null {
  if (q.kind !== 'single' || q.correct?.length !== 1 || (q.options?.length ?? 0) < 3) return null;
  const mixed = shuffled(rand, q.options!).slice();
  const right = mixed.find((o) => o.id === q.correct![0])!;
  const list = mixed.length > options ? shuffled(rand, [right, ...mixed.filter((o) => o !== right).slice(0, options - 1)]) : mixed;
  return { id, kind: 'mcq', topic, skill: 'know', ...(q.topic !== 'other' ? { maths: q.topic, skill: 'apply' as const } : {}), ...(weak ? { weak } : {}), prompt: q.prompt, options: list.map((o) => o.text), right: list.indexOf(right), why: q.explanation };
}
export function mathsMcq(topic: PracticeTopic, title: string, id: string, seed: number, options: number, weak?: boolean): PaperQuestion {
  const p = makeProblem(topic, seed);
  const list = choicesFor(p, seed);
  const texts = list.map((o) => `$${o.text}$`);
  // A fifth choice, as in A/L papers.
  if (options === 5) texts.push('None of these');
  return { id, kind: 'mcq', topic: title, maths: topic, skill: 'apply', ...(weak ? { weak } : {}), prompt: p.text, options: texts, right: list.findIndex((o) => o.correct), why: p.steps.map(stepText).join('\n') };
}
/** One sum as a part of a longer question. Every line of the solution can earn marks. */
function mathsPart(topic: PracticeTopic, seed: number, kind: number, marks: number, id: string, label: string): AnswerPart {
  const p = makeProblem(topic, seed, kind);
  // The last line of the solution is the answer, which has its own marks.
  const lines = p.steps.map(stepText).slice(0, Math.max(1, p.steps.length - 1));
  const steps = marks > 2 ? lines.slice(0, Math.min(lines.length, marks - 1)) : [];
  const share = split(marks, [...steps.map(() => 1), marks > 2 ? 2 : 1]);
  return { id, label, ask: p.text, marks, answer: `$${p.answerTex}$`, points: [...steps.map((text, i) => ({ text, marks: share[i] })), { text: `The right answer: $${p.answerTex}$`, marks: share.at(-1)! }], check: { mode: p.mode, statement: p.statement, answer: p.answer } };
}
/** The same for a chapter that has only sums. */
function sumPart(title: string, lang: Lang, seed: number, kind: number, marks: number, id: string, label: string): AnswerPart {
  const s = makeSum(title, seed, kind, lang)!;
  const steps = marks > 2 ? linesOfSum(s).slice(0, Math.min(s.steps.length - 1, marks - 1)) : [];
  const share = split(marks, [...steps.map(() => 1), marks > 2 ? 2 : 1]);
  return { id, label, ask: s.ask, marks, answer: answerOf(s), points: [...steps.map((text, i) => ({ text, marks: share[i] })), { text: `${lang === 'si' ? 'නිවැරදි පිළිතුර' : 'The right answer'}: ${answerOf(s)}`, marks: share.at(-1)! }], check: s.check };
}
const LABELS = ['(a)', '(b)', '(c)', '(d)', '(e)', '(f)'];
const pointsFrom = (facts: string[], marks: number): PaperPoint[] => { const list = facts.slice(0, Math.max(1, marks)); const share = split(marks, list.map(() => 1)); return list.map((text, i) => ({ text, marks: share[i] })); };

/** All multiple-choice questions a unit can give, in a mixed order. */
function mcqs(u: Unit, lang: Lang, options: 4 | 5, seed: number, most: number, id: () => string): PaperQuestion[] {
  const rand = seeded(seed + 3);
  if (u.maths) return Array.from({ length: most }, (_, i) => mathsMcq(u.maths!, u.title, id(), seed * 31 + i * 17, options, u.weak));
  if (u.sums) return Array.from({ length: most }, (_, i) => sumQuestion(u.title, seed * 31 + i * 17, seed + i, lang, 'x', options)).flatMap((q) => { const made = q && fromQuiz(q, u.title, id(), options, rand, u.weak); return made ? [{ ...made, skill: 'apply' as const }] : []; });
  const ready = shuffled(rand, u.ready ?? []).flatMap((q) => fromQuiz(q, u.title, id(), options, rand, u.weak) ?? []);
  const facts = factsIn(u.text);
  const made = lang === 'en' && !gapWords(u.text)
    ? makeQuestions(facts, u.title, seed, most).flatMap((q) => fromQuiz(q, u.title, id(), options, rand, u.weak) ?? [])
    : linesOf(u.text, seed, most).map((g): PaperQuestion => { const list = shuffled(rand, [g.answer, ...g.others.slice(0, options - 1)]); return { id: id(), kind: 'mcq', topic: u.title, skill: 'know', ...(u.weak ? { weak: true } : {}), prompt: `${SAY[lang].fill} “${g.line}”`, options: list, right: list.indexOf(g.answer), why: g.full }; });
  const seen = new Set(ready.map((q) => q.prompt));
  return [...ready, ...made.filter((q) => !seen.has(q.prompt))].slice(0, most);
}
/** Short questions, worth two marks each. */
function shorts(u: Unit, lang: Lang, marks: number, seed: number, most: number, id: () => string): PaperQuestion[] {
  const base = (i: string) => ({ id: i, kind: 'written' as const, topic: u.title, ...(u.weak ? { weak: true } : {}) });
  if (u.maths) return Array.from({ length: most }, (_, i) => { const q = id(); return { ...base(q), maths: u.maths, skill: 'apply', prompt: '', parts: [mathsPart(u.maths!, seed * 13 + i * 29, i + seed, marks, `${q}a`, '')] }; });
  if (u.sums) return Array.from({ length: most }, (_, i) => { const q = id(); return { ...base(q), skill: 'apply', prompt: '', parts: [sumPart(u.title, lang, seed * 13 + i * 29, i + seed, marks, `${q}a`, '')] }; });
  const rand = seeded(seed + 5);
  const S = SAY[lang];
  const facts = factsIn(u.text);
  const out: PaperQuestion[] = [];
  const add = (skill: PaperQuestion['skill'], ask: string, answer: string) => { const q = id(); out.push({ ...base(q), skill, prompt: '', parts: [{ id: `${q}a`, label: '', ask, marks, answer, points: [{ text: answer, marks }] }] }); };
  if (lang === 'en') {
    for (const w of wordsIn(facts).filter((x) => x.word.split(/\s+/).length < 4 && !/^(what|this|these|it|there|which)\b/i.test(x.word))) add('know', S.what(w.word), w.meaning);
    for (const d of datesIn(facts)) add('know', S.when(d.name), String(d.year));
    for (const q of makeQuestions(facts, u.title, seed + 9, most).filter((x) => /______/.test(x.prompt))) add('know', `${S.word} “${q.prompt.replace(/^.*?“|”$/g, '')}”`, q.options!.find((o) => o.id === q.correct![0])!.text);
  } else for (const g of linesOf(u.text, seed + 9, most)) add('know', `${S.word} “${g.line}”`, g.answer);
  return shuffled(rand, out).slice(0, most);
}
/** Structured and essay questions, each from one part of the text. */
function longs(u: Unit, lang: Lang, kind: 'structured' | 'essay', marks: number, seed: number, most: number, id: () => string): PaperQuestion[] {
  const rand = seeded(seed + 7);
  const S = SAY[lang];
  const base = (i: string) => ({ id: i, kind: 'written' as const, topic: u.title, ...(u.weak ? { weak: true } : {}) });
  if (u.maths) return Array.from({ length: most }, (_, i) => {
    const q = id();
    const n = marks > 40 ? 4 : marks > 9 ? 3 : 2;
    const kinds = shuffled(rand, Array.from({ length: kindsOf(u.maths!) }, (_, k) => k));
    const share = split(marks, Array.from({ length: Math.min(n, Math.max(2, kinds.length)) }, (_, k) => k + 2));
    return { ...base(q), maths: u.maths, skill: 'apply', prompt: S.find, parts: share.map((m, k) => mathsPart(u.maths!, seed * 37 + i * 101 + k * 7, kinds[k % kinds.length], m, `${q}${k}`, LABELS[k])) };
  });
  if (u.sums) return Array.from({ length: most }, (_, i) => {
    const q = id();
    const share = split(marks, Array.from({ length: marks > 40 ? 4 : marks > 9 ? 3 : 2 }, (_, k) => k + 2));
    return { ...base(q), skill: 'apply', prompt: S.find, parts: share.map((m, k) => sumPart(u.title, lang, seed * 37 + i * 101 + k * 7, (seed + i + k) % sumKinds(u.title), m, `${q}${k}`, LABELS[k])) };
  });
  const sections = lang === 'en' && !gapWords(u.text) ? sectionsOf(u.text, u.title) : [{ title: u.title, facts: linesOf(u.text, seed, 60).map((g) => g.full) }].filter((s) => s.facts.length > 1);
  const facts = factsIn(u.text);
  const words = lang === 'en' ? wordsIn(facts).filter((x) => x.word.split(/\s+/).length < 4 && !/^(what|this|these|it|there|which)\b/i.test(x.word)) : [];
  // Long sections give more than one question.
  const cuts = shuffled(rand, sections.flatMap((s) => { const size = 10; return Array.from({ length: Math.max(1, Math.floor(s.facts.length / size)) }, (_, k) => ({ title: s.title, facts: s.facts.slice(k * size, (k + 1) * size) })); }));
  return cuts.slice(0, most).map((s, i): PaperQuestion => {
    const q = id();
    const about = s.title === u.title ? u.title : `${u.title}: ${s.title}`;
    const mixed = shuffled(rand, s.facts);
    // A word this part of the text really uses.
    const here = s.facts.join(' ').toLowerCase();
    const w = shuffled(rand, words.filter((x) => here.includes(x.word.toLowerCase())))[0];
    const gap = lang === 'en' ? undefined : linesOf(s.facts.join(' '), seed + i, 1)[0];
    const parts: { ask: string | ((marks: number) => string); answer: string; facts: string[]; weight: number }[] = kind === 'structured'
      ? [
        ...(w ? [{ ask: S.what(w.word), answer: w.meaning, facts: [w.meaning], weight: 2 }] : gap ? [{ ask: `${S.word} “${gap.line}”`, answer: gap.answer, facts: [gap.answer], weight: 1 }] : []),
        { ask: (m) => S.say(Math.min(5, m, mixed.length), s.title), answer: '', facts: mixed.slice(0, 5), weight: 3 },
        { ask: S.explain(s.title), answer: s.facts.slice(0, 4).join(' '), facts: s.facts.slice(0, 4), weight: 4 },
        { ask: S.use, answer: S.example, facts: [S.example], weight: 2 },
      ]
      : [
        { ask: S.explain(s.title), answer: s.facts.slice(0, 5).join(' '), facts: s.facts.slice(0, 5), weight: 5 },
        { ask: (m) => S.say(Math.min(5, m, mixed.length), about), answer: '', facts: mixed.slice(0, 5), weight: 4 },
        { ask: S.use, answer: S.example, facts: [S.example], weight: 2 },
      ];
    const share = split(marks, parts.map((p) => p.weight));
    return { ...base(q), skill: kind === 'structured' ? 'understand' : 'think', prompt: S.about(about), parts: parts.map((p, k) => { const points = pointsFrom(p.facts, share[k]); return { id: `${q}${k}`, label: LABELS[k], ask: typeof p.ask === 'string' ? p.ask : p.ask(share[k]), marks: share[k], answer: p.answer || points.map((x) => x.text).join(' '), points }; }) };
  });
}
/** How much of a paper is about weak points, when it also asks about other things. One weak point does not fill the paper. */
export const weakShare = (units: { weak?: boolean }[]): number => { const n = units.filter((u) => u.weak).length; return !n ? 0 : n === units.length ? 1 : Math.min(2 / 3, 0.25 + n * 0.15); };
/**
 * Fills one part of a paper. Units take turns, and weak points get their share of the questions.
 * It returns fewer questions when the text has no more to ask.
 */
export function fillPart(part: PaperPart, units: Unit[], lang: Lang, seed: number, need = part.count, used: ReadonlySet<string> = new Set()): PaperQuestion[] {
  if (!units.length) return [];
  let n = 0;
  const id = () => `${part.id}-${seed % 100000}-${n++}`;
  const make = (u: Unit, i: number) => (part.kind === 'mcq' ? mcqs(u, lang, part.options, seed + i * 7, need, id) : part.kind === 'short' ? shorts(u, lang, part.marks, seed + i * 7, need, id) : longs(u, lang, part.kind, part.marks, seed + i * 7, need, id)).filter((q) => !used.has(keyOf(q)));
  const heaps = units.map((u, i) => ({ weak: !!u.weak, list: make(u, i) }));
  const mixed = heaps.some((h) => h.weak) && heaps.some((h) => !h.weak);
  const out: PaperQuestion[] = [];
  const seen = new Set<string>();
  const at = { weak: 0, rest: 0 };
  const take = (weak: boolean | null): boolean => {
    const mine = heaps.filter((h) => weak === null || h.weak === weak);
    for (let k = 0; k < mine.length; k++) {
      const key = weak ? 'weak' : 'rest';
      const q = mine[at[key]++ % mine.length].list.shift();
      if (q && !seen.has(keyOf(q))) { seen.add(keyOf(q)); out.push(q); return true; }
      if (q) k--;
    }
    return false;
  };
  const share = weakShare(units);
  let weak = 0;
  while (out.length < need) {
    if (!mixed) { if (!take(null)) break; continue; }
    const first = weak < share * (out.length + 1);
    if (!take(first) && !take(!first)) break;
    if (out.at(-1)!.weak) weak++;
  }
  return out;
}
/** The same question in two papers has the same key. */
export const keyOf = (q: PaperQuestion) => (q.prompt + (q.kind === 'written' ? q.parts.map((p) => p.ask).join('|') : '')).toLowerCase().replace(/\s+/g, ' ');
/** When a part has fewer questions than it should, it asks for fewer answers. False when it has none at all. */
export function settle(part: PaperPart): boolean {
  if (part.questions.length < part.count) { part.answer = part.count === part.answer ? part.questions.length : Math.min(part.answer, part.questions.length); part.count = part.questions.length; }
  return part.count > 0;
}
/** A multiple-choice question of a paper as a question the app can ask again on another day. */
export const asQuiz = (q: Extract<PaperQuestion, { kind: 'mcq' }>): QuizQuestion => ({ id: q.id, kind: 'single', topic: (q.maths ?? 'other') as TopicId, prompt: q.prompt, options: q.options.map((text, i) => ({ id: 'abcde'[i], text })), correct: ['abcde'[q.right]], explanation: q.why, hints: ['Read the question once more, slowly.', 'Cross out the choices that cannot be right.', 'Say what you remember about this topic first.', q.why], points: 1 });
