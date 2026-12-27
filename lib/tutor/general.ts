/** Lessons on any subject, made from a text: the student's own notes or an article. No AI model is used. */
import { subjectPicture } from '@/lib/content/drawings';
import type { OutlineItem, Pace, QuizQuestion, Scene } from '@/types';
import { textPage, type PlanItem } from '@/lib/content/build';
import { seeded, shuffled } from '@/lib/math/generators';
import { whatTitle } from './plan';

export interface Word { word: string; meaning: string }
interface Part { title: string; lines: string[] }

const heading = (text: string) => text.length <= 64 ? text : `${text.slice(0, 61).replace(/\s+\S*$/, '')}…`;
const SKIP = /^(see also|references?|external links|further reading|notes|bibliography|sources|gallery|related pages|other websites|more reading|citations|footnotes|works cited|in popular culture|etymology|publications)$/i;
const DANGLING = /^(however|but|also|where|which|whose|and|or|it|its|this|these|those|they|their|he|she|his|her|such|for example|for instance|then|both|another|other|as a result|therefore|thus|because of this|in addition|there|of (these|those|this)|in this|at (the|this) time|we have no|we do|it is not known)\b/i;
const COMMON = new Set('about above after again against almost along already although always among another around became because become been before began being below better between beyond both called cannot common could different does doing during each early either enough especially even every example first follow following found from further given great group having help here however important include including into itself just kind known large later least less like likely made main make makes making many might more most much must near nearly need never next often once only other others over part people perhaps place point possible same several should since small some something still such take than that their them themselves then there these they thing things this those though three through time times today together toward under until upon used using usually various very want water way ways well were what when where whether which while whole whose will with within without work world would year years your number order result results form forms type types name names state states century side sides end area areas'.split(' '));

/** Brackets with sounds, other scripts or empty leftovers, and broken formula text, are taken out. */
const tidy = (text: string) =>
  text.replace(/^.*\\(displaystyle|begin).*$/gm, '').replace(/\s*[([][^()[\]]*(?:[ˈːəɪʊ;/]|pronounced|listen|Greek|Latin|lit\.|Sinhala|Tamil|Arabic|\d+\])[^()[\]]*[)\]]/g, '').replace(/\s*\(\s*[,;]?\s*\)/g, '').replace(/\$/g, 'USD ').replace(/[ \t]+/g, ' ').replace(/ ([,.;])/g, '$1');

export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const piece of text.split(/(?<=[.!?]["”’]?)\s+(?=["“'(]?[\p{Lu}\p{Lo}\d])/u)) {
    const last = out.at(-1);
    if (last && /(?:\b(?:e\.g|i\.e|Dr|Mr|Mrs|Ms|St|ca?|vs|No|Prof|Gen|Mt|Rs)|\b\p{Lu})\.$/u.test(last)) out[out.length - 1] = `${last} ${piece}`;
    else out.push(piece.trim());
  }
  return out.filter((s) => s.length >= 35 && s.length <= 230 && /[.!?]["”’]?$/.test(s) && !/[{}\\|=]/.test(s));
}
function read(text: string): { parts: Part[]; words: Word[] } {
  const parts: Part[] = [{ title: '', lines: [] }];
  const words: Word[] = [];
  let skip = false;
  for (const raw of tidy(text).split('\n')) {
    const line = raw.trim();
    const head = line.match(/^(={2,5})\s*(.+?)\s*\1$/) ?? line.match(/^(#{1,3})\s+(.+)$/);
    if (head) {
      const sub = head[1].length > 2 && head[1][0] === '=';
      if (!sub) skip = SKIP.test(head[2]);
      if (!sub && !skip) parts.push({ title: heading(head[2]), lines: [] });
      // An empty line keeps "These volcanoes…" from joining a sentence that stood under another small heading.
      if (sub && !skip) parts[parts.length - 1].lines.push('');
    } else if (line && !skip) {
      const at = parts[parts.length - 1];
      const pair = /^key ?words$/i.test(at.title) && line.match(/^([^:]{2,40}): (.{8,140})$/);
      if (pair) words.push({ word: pair[1], meaning: pair[2][0].toUpperCase() + pair[2].slice(1) });
      else at.lines.push(...sentences(line));
    }
  }
  return { parts: parts.filter((p) => p.lines.some(Boolean)), words };
}
/** The first clear sentences. One that starts with "It" or "This" is only kept right after the sentence it talks about. */
function pick(lines: string[], count: number, near: (s: string) => boolean = () => true): string[] {
  const out: number[] = [];
  lines.forEach((s, i) => { if (s && !/:$/.test(s) && out.length < count && (DANGLING.test(s) ? out.at(-1) === i - 1 : near(s))) out.push(i); });
  return out.length > 1 || count < 2 ? out.map((i) => lines[i]) : lines.length > 1 && near('') === false ? pick(lines, count) : out.map((i) => lines[i]);
}
/** "A volcano is a …" gives a word and its meaning. */
function defined(lines: string[]): Word[] {
  return lines.flatMap((s) => {
    // A bracket in the middle would cut the meaning off at the comma inside it.
    const m = s.replace(/\s*\([^()]*\)/g, '').match(/^(?:The |An? )?([\p{L}][\p{L}’' -]{3,34}?) (?:is|are) ((?:an?|the|any|when|where|one of)\s.{14,110}?)[.,;]/u);
    return m && !DANGLING.test(m[1]) && m[1].split(' ').length < 5 && !/\b(there|most|some|many|who|which|that|and)\b/i.test(m[1]) ? [{ word: m[1][0].toUpperCase() + m[1].slice(1), meaning: m[2][0].toUpperCase() + m[2].slice(1) }] : [];
  });
}
const shorten = (t: string, max: number) => (t.length <= max ? t : `${t.slice(0, max).replace(/[\s,;]+\S*$/, '')}…`);
/** A meaning needs three words or more, and no two words may share one. */
const uniqueWords = (list: Word[]) => list.filter((w) => w.meaning.split(' ').length > 2).filter((w, i, all) => all.findIndex((x) => x.word.toLowerCase() === w.word.toLowerCase() || x.meaning.toLowerCase() === w.meaning.toLowerCase()) === i).map((w) => ({ word: w.word, meaning: shorten(w.meaning, 96) }));

const stem = (w: string) => w.toLowerCase().replace(/(ies|es|s)$/, '').slice(0, 6);
/** Words that behave like nouns: "the", "of" or "from" stands in front, and the group of words ends right after them. */
const LEAD = "\\b(?:the|an?|of|from|into|by|with|and|called|their|its|as|through)\\s+(\\p{Ll}{4,16})\\b";
const END = '(?=[.,;:)]|\\s+(?:of|is|are|was|were|in|on|and|or|to|from|by|with|that|which|can|has|have|had|for|at|as|will|may|when|where|into|than|but)\\b)';
function nouns(text: string): Map<string, number> {
  const all = new Map<string, number>();
  const collect = (rule: string) => { for (const [, w] of text.matchAll(new RegExp(rule, 'gu'))) if (!COMMON.has(w) && !/(ly|ed|ing|ive|ous|ful|able|ible|ant|ent|ic|al|ary|less|er|est|i[sz]e)$/.test(w)) all.set(w, (all.get(w) ?? 0) + 1); };
  collect(LEAD + END);
  // Short notes have few words to choose from, so the rule is looser there.
  if (all.size < 14) { all.clear(); collect(LEAD.replace('|with|and', '')); }
  return all;
}
/** The words of a text with their meanings. */
export function wordsIn(text: string): Word[] {
  const { parts, words } = read(text);
  return uniqueWords([...words, ...defined(parts.flatMap((p) => p.lines))]);
}
/** The first clear sentence of each part. */
export const mainPoints = (text: string, count: number): string[] => [...new Set(read(text).parts.map((p) => pick(p.lines, 1)[0]).filter(Boolean))].slice(0, count);
/** Events with a year: "In 1815, the kingdom fell" gives 1815 and the rest of the sentence. */
export function datesIn(text: string): { year: number; name: string }[] {
  const seen = new Set<string>();
  return read(text).parts.flatMap((p) => p.lines).flatMap((s) => {
    const m = s.match(/\b(1\d{3}|20[0-2]\d)\b/);
    if (!m || seen.has(m[1]) || DANGLING.test(s) || (s.match(/\b(?:1\d{3}|20[0-2]\d)\b/g) ?? []).length > 1) return [];
    seen.add(m[1]);
    const name = s.replace(/^(?:In|On|By|Since|Around|About)\s[^,]{0,24}\d{4}\s*[,–-]?\s*/i, '').replace(/\s*\(?\b(?:in|on|by|since|around)\s(?:\d{1,2}\s)?(?:\p{Lu}\p{Ll}+\s)?(?:\d{1,2},\s)?\d{4}\)?/u, '').replace(/[.]$/, '').trim();
    return name.length > 12 ? [{ year: +m[1], name: shorten(name[0].toUpperCase() + name.slice(1), 90) }] : [];
  });
}
const HINT = 'Read the whole sentence, then try each choice in the gap.';
export function makeQuestions(text: string, title: string, seed: number, count: number, first: string[] = []): QuizQuestion[] {
  const { parts, words } = read(text);
  const rand = seeded(seed);
  const body = parts.flatMap((p) => p.lines.map((s) => ({ s, page: p.title || title })));
  const order = [...body.filter((b) => first.includes(b.s)), ...shuffled(rand, body.filter((b) => !first.includes(b.s)))];
  const known = nouns(body.map((b) => b.s).join(' '));
  const inTitle = new Set((title.toLowerCase().match(/\p{L}{4,}/gu) ?? []).map(stem));
  const years = [...new Set(body.flatMap((b) => b.s.match(/\b1\d{3}\b|\b20[0-2]\d\b/g) ?? []))];
  const out: QuizQuestion[] = [];
  const used = new Set<string>();
  const add = (prompt: string, right: string, wrong: string[], explanation: string, hints: QuizQuestion['hints']) => {
    const options = shuffled(rand, [right, ...wrong]).map((t, i) => ({ id: 'abcd'[i], text: t }));
    out.push({ id: `g${seed}-${out.length}`, kind: 'single', topic: 'other', prompt, options, correct: [options.find((o) => o.text === right)!.id], explanation, hints, points: 1 });
  };
  const meanings = uniqueWords([...words, ...defined(body.map((b) => b.s))]);
  if (meanings.length >= 4)
    for (const w of shuffled(rand, meanings).slice(0, Math.max(1, Math.floor(count / 3)))) {
      const others = shuffled(rand, meanings.filter((x) => x.word !== w.word)).slice(0, 3);
      add(`Which one describes “${w.word}”?`, w.meaning, others.map((x) => x.meaning), `${w.word}: ${w.meaning}`, ['Say what you remember about the word first. Then read the choices.', 'Cross out the choices that belong to other words in this lesson.', `It is not “${others[0].meaning}”.`, `${w.word}: ${w.meaning}`]);
      used.add(stem(w.word));
    }
  for (const { s, page } of order) {
    if (out.length >= count) break;
    if (DANGLING.test(s) || s.length < 32) continue;
    const year = s.match(/\b(?:in|since|until|from) (1\d{3}|20[0-2]\d)\b/i)?.[1];
    if (year && !used.has(year)) {
      const near = [...shuffled(rand, years.filter((y) => y !== year && !s.includes(y))), ...shuffled(rand, [-12, -7, 5, 9, 14]).map((n) => String(+year + n))].filter((y, i, l) => l.indexOf(y) === i).slice(0, 3);
      used.add(year);
      add(`Which year is missing? “${s.replace(year, '______')}”`, year, near, s, ['Think about what happened before it and what happened after it.', `This is from “${page}”.`, `The first two digits are ${year.slice(0, 2)}.`, `It is ${year}. ${s}`]);
      continue;
    }
    const inside = [...new Set(s.match(/\p{Ll}{4,16}/gu) ?? [])].filter((w) => known.has(w) && !used.has(stem(w)) && !inTitle.has(stem(w)) && (s.match(new RegExp(`\\b${w}\\b`, 'g')) ?? []).length === 1).sort((a, b) => known.get(b)! - known.get(a)!);
    const target = inside[0];
    if (!target) continue;
    const many = (w: string) => /[^s]s$/.test(w);
    const others = (same: boolean) => shuffled(rand, [...known.keys()].filter((w) => (!same || many(w) === many(target)) && stem(w) !== stem(target) && !s.toLowerCase().includes(w.slice(0, 5)) && !inTitle.has(stem(w)))).filter((w, i, l) => l.findIndex((x) => stem(x) === stem(w)) === i).slice(0, 3);
    const alike = others(true);
    const wrong = alike.length < 3 ? others(false) : alike;
    if (wrong.length < 3) continue;
    used.add(stem(target));
    add(`Which word is missing? “${s.replace(new RegExp(`\\b${target}\\b`), '______')}”`, target, wrong, s, [HINT, `This is from “${page}”.`, `It starts with “${target[0]}” and has ${target.length} letters.`, `It is “${target}”. ${s}`]);
  }
  return shuffled(rand, out);
}

const PAGES: Record<Pace, number> = { guided: 3, standard: 4, challenge: 5 };
export interface Source { title: string; text: string; pace: Pace; interactive: boolean; seed: number; credit?: string; picture?: { src: string; alt: string }; /** A short wish gives a short lesson. */ minutes?: number | null; /** Sentences from other websites, each with the name of the website. */ web?: string[] }
/** Null when the text is too short to teach from. */
export function generalOutline(src: Source): PlanItem[] | null {
  const { parts, words } = read(src.text);
  if (parts.reduce((n, p) => n + p.lines.length, 0) < 4) return null;
  const id = (k: string) => `page-${src.seed}-${k}`;
  // Notes without headings are cut into pages of three sentences.
  const lead = parts[0];
  const rest = parts.length > 2 ? parts.slice(1) : parts.flatMap((p) => p.lines).slice(3).reduce<Part[]>((all, s, i) => { if (i % 3 === 0) all.push({ title: `Key points ${all.length + 2}`, lines: [] }); all.at(-1)!.lines.push(s); return all; }, []);
  const opening = pick(lead.lines, 3);
  // An article has more parts than a lesson needs. The parts that talk most about the topic are kept, in their own order.
  const about = [...(src.title.toLowerCase().match(/\p{L}{4,}/gu) ?? []), ...words.map((w) => w.word.toLowerCase())].map(stem);
  const onTopic = (line: string) => about.some((w) => line.toLowerCase().includes(w));
  const near = (p: Part) => p.lines.filter(onTopic).length / (p.lines.length + 1);
  const pages = rest.map((p) => ({ title: p.title, points: src.credit ? pick(p.lines, 3, onTopic) : pick(p.lines, 3), near: src.credit ? near(p) : 1 })).filter((p) => p.points.length >= Math.min(2, 1 + +(parts.length > 2)));
  const best = [...pages].sort((x, y) => y.near - x.near).slice(0, src.minutes && src.minutes <= 12 ? 2 : PAGES[src.pace]);
  // How it works comes before its history, whatever the order of the article.
  const later = (p: { title: string }) => +(!!src.credit && /^(?:origins?|history|discovery|research|evolution|legacy|in culture)\b/i.test(p.title));
  const body = pages.filter((p) => best.includes(p)).sort((a, b) => later(a) - later(b)).map((p) => (src.credit && /^(?:the )?(?:process|mechanism|stages|steps|function)$/i.test(p.title) ? { ...p, title: 'How it works' } : p));
  // The app draws a picture for subjects it knows. It goes on the first page when the article has no photo, else on the next one.
  const drawn = subjectPicture(src.title);
  const meanings = uniqueWords([...words, ...defined(parts.flatMap((p) => p.lines))]).slice(0, 6);
  const start = src.title.length < 44 ? whatTitle(src.title) : 'The main idea';
  const items: PlanItem[] = [{ id: id('start'), title: start, type: 'slide', points: opening.length ? opening : lead.lines.slice(0, 3), extra: { page: 0, picture: src.picture ?? drawn ?? undefined } }];
  if (meanings.length >= 3) items.push({ id: id('words'), title: 'Key words', type: 'slide', points: meanings.map((w) => `${w.word}: ${w.meaning}`), extra: { words: meanings } });
  // What classmates ask is answered with a sentence of the text that is not on the page.
  const shown = new Set(body.flatMap((p) => p.points));
  body.forEach((p, i) => {
    const word = meanings.find((w) => p.points.some((l) => l.toLowerCase().includes(w.word.toLowerCase())) && !items.some((x) => x.extra?.asks?.some((a) => a.text.includes(`“${w.word}”`))));
    const more = (rest.find((r) => r.lines.includes(p.points[0]))?.lines ?? []).find((l) => l && !shown.has(l) && !DANGLING.test(l) && !/:$/.test(l) && (!src.credit || onTopic(l)));
    const asks = [
      ...(more ? [{ role: i % 2 ? 'thinker' : 'curious', text: i % 2 ? `Is that everything, or is there something else to think about?` : `Miss, can you tell us one more thing about ${p.title === 'How it works' ? 'how it works' : `“${p.title}”`}?`, answer: more }] : []),
      ...(word && !more ? [{ role: 'curious', text: `Miss, what does “${word.word}” mean here?`, answer: `${word.word}: ${word.meaning}` }] : []),
      ...(i === body.length - 1 ? [{ role: 'notes', text: 'Miss, what is the most important thing to write down?', answer: `Write this: ${p.points[0]}` }] : []),
    ].slice(0, 2);
    items.push({ id: id(`part${i}`), title: p.title, type: 'slide', points: p.points, extra: { asks, ...(i === 0 && src.picture && drawn ? { picture: drawn } : {}) } });
  });
  if ((src.web?.length ?? 0) > 1) items.push({ id: id('web'), title: 'What other websites say', type: 'slide', points: src.web!, extra: { asks: [{ role: 'thinker', text: 'Miss, how do we know a website is right?', answer: 'Look for the same fact on two websites, and check who wrote it.' }] } });
  if (parts.length > 2 && body.length > 2) items.push({ id: id('map'), title: 'The lesson in one picture', type: 'slide', points: body.map((p) => p.title), extra: { map: { title: src.title, parts: body.map((p) => ({ name: p.title, words: words.filter((w) => p.points.some((l) => l.toLowerCase().includes(w.word.toLowerCase()))).slice(0, 2).map((w) => w.word) })) } } });
  if (meanings.length >= 3 && src.interactive && (src.pace === 'guided' || meanings.length < 4)) items.push({ id: id('match'), title: 'Match the words', type: 'interactive', want: 'game', points: ['Match each word with its meaning.'], extra: { words: meanings.slice(0, 5) } });
  const questions = makeQuestions(src.text, src.title, src.seed, src.pace === 'guided' ? 5 : 6, items.flatMap((i) => i.points));
  if (questions.length >= 2) items.push({ id: id('quiz'), title: 'Quick check', type: 'quiz', points: [`${questions.length} questions about this lesson`], extra: { questions } });
  items.push({ id: id('recap'), title: 'What to remember', type: 'slide', points: items.filter((i) => i.type === 'slide' && !i.extra?.words && !i.extra?.map && i.id !== id('web')).map((i) => i.points[0]).slice(0, 5), extra: { credit: src.credit } });
  items.forEach((item, i) => { if (item.extra) item.extra.page = i; });
  return items;
}
/** Sentences for a page that only has a title. Words that are rare in the text say most about which sentence is meant. */
function linesAbout(title: string, text: string): string[] {
  const lines = read(text).parts.flatMap((p) => p.lines).filter((l) => l && !DANGLING.test(l));
  const example = /\bexamples?\b/i.test(title);
  const words = (title.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((w) => !COMMON.has(w) && !/^(?:examples?|page|about)$/.test(w)).map(stem);
  const weight = (w: string) => { const n = lines.filter((l) => l.toLowerCase().includes(w)).length; return n ? 1 / n : 0; };
  const rows = lines.map((line, at) => ({ line, at, score: words.reduce((n, w) => n + (line.toLowerCase().includes(w) ? weight(w) : 0), 0) + (example && /\b(?:for example|for instance|such as|e\.g\.)/i.test(line) ? 1 : 0) }));
  return rows.filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).sort((a, b) => a.at - b.at).map((r) => r.line);
}
/** One page. Pages the student added or changed by hand are filled from the same text. */
export function generalScene(item: OutlineItem, input: { seed: number; material: string; earlier?: string[] }): Scene {
  const extra = { page: input.earlier?.length, ...(item as PlanItem).extra };
  const base = { id: item.id, title: item.title, points: item.points, topic: 'other' as const, status: 'ready' as const };
  const say = (text: string) => [{ id: `${item.id}-a0`, type: 'SPEAK' as const, role: 'teacher', text }];
  if (item.type === 'quiz') {
    const questions = extra.questions ?? makeQuestions(input.material || item.points.join(' '), item.title, input.seed, 5);
    if (questions.length) return { ...base, content: { type: 'quiz', questions }, actions: say('Try these. If you get stuck, ask for a hint.') };
  }
  if (item.type === 'interactive') {
    const { parts, words } = read(input.material);
    const pairs = extra.words ?? uniqueWords([...words, ...defined(parts.flatMap((p) => p.lines))]).slice(0, 5);
    if (pairs.length >= 3) return { ...base, content: { type: 'interactive', kind: 'word-match', html: JSON.stringify(pairs), challenge: 'Match each word with its meaning.', tip: 'Start with the word you know best. The last ones are easier.' }, actions: say('Tap a word, then tap its meaning.') };
  }
  if (item.points.length || extra.words || extra.map) return textPage(item, 'other', undefined, extra);
  const points = linesAbout(item.title, input.material);
  // An empty page helps nobody. The student sees that it could not be made, and can try again or write it.
  if (!points.length) throw new Error('Nothing in the text is about this page.');
  return textPage({ ...item, points }, 'other', undefined, extra);
}
