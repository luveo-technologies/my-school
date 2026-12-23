/**
 * Pages a student can do something with: simulations, games, code and projects.
 * This file makes them without an AI model, from the words, questions and dates of the lesson itself.
 */
import type { CodeTask, Course, InteractiveContent, Make, OutlineItem, ProjectPlan, QuestLength, QuestStyle, Scene, SceneContent, TopicId } from '@/types';
import { plainText } from '@/lib/math/plain';
import type { PracticeTopic } from '@/lib/math/generators';
import { cleanPoints } from '@/lib/tutor/plan';
import { makeQuestions, wordsIn, type Word } from '@/lib/tutor/general';
import { builtInQuest, planOf, styleFor, type QuestSource } from '@/lib/project/quest';
import { questionsFor } from './build';
import { fromPoints } from './deck';
import { formulaById } from './formulas';
import { labFor, LABS } from './labs';
import { TOPICS } from './topics';

export interface MakeAsk { id: string; title: string; topic: TopicId; material: string; seed: number; used?: string[]; quest?: OutlineItem['quest']; /** What the student asked for. */ wish?: string }
type Made = { title: string; points: string[]; content: SceneContent; say: string };

/** Names of what a lesson already has, so the next one is different. */
export const usedIn = (scenes: Scene[]): string[] => scenes.flatMap((s) => (s.content?.type === 'interactive' ? [s.content.kind === 'lab' ? s.content.html! : s.content.kind] : s.content?.type === 'code' ? [s.content.goal] : s.content?.type === 'pbl' ? [s.content.templateId] : []));
/** The lesson as text, with its key words, for making more pages about it. */
/** Most students have never written code, so it is only offered in a lesson about it. */
export const aboutCode = (c: Course) => c.scenes.some((s) => s.content?.type === 'code') || /\b(cod(e|ing)|program\w*|python|javascript|html|css|algorithms?)\b/i.test(`${c.title} ${c.prompt ?? ''}`);
export const materialOf = (course: Course): string => course.scenes.filter((s) => s.content?.type === 'slide').map((s) => `== ${s.title} ==\n${cleanPoints(s.points, 'slide').join('\n')}`).join('\n').slice(0, 20_000);

/* ---------- Simulations ---------- */
function simulation({ title, topic, used = [] }: MakeAsk): Made | null {
  if (topic !== 'other') {
    const { play } = TOPICS[topic];
    return used.includes(play.kind) ? null : { title: 'Your turn to try', points: [play.challenge], content: { type: 'interactive', kind: play.kind, challenge: play.challenge, tip: play.tip, style: 'simulation' }, say: play.moves[0]?.say.en ?? 'Change something and watch what happens.' };
  }
  const first = LABS.find((l) => title.includes(l.name)) ?? labFor(title);
  const lab = first && !used.includes(first.id) ? first : LABS.find((l) => l.match.test(title) && !used.includes(l.id));
  return lab ? { title: lab.name, points: [lab.challenge], content: { type: 'interactive', kind: 'lab', html: lab.id, challenge: lab.challenge, tip: lab.tip, style: 'simulation' }, say: lab.say } : null;
}

/* ---------- Games ---------- */
function raceQuestions({ title, topic, material, seed }: MakeAsk) {
  const list = topic === 'other' ? makeQuestions(material, title, seed + 3, 10) : questionsFor([topic as PracticeTopic], seed + 40, 24, 'guided').filter((q) => q.kind === 'single');
  return list.filter((q) => q.options?.length === 4 && q.correct?.length === 1).map((q) => ({ q: plainText(q.prompt), o: q.options!.map((o) => plainText(o.text)), a: q.options!.findIndex((o) => o.id === q.correct![0]) }));
}
function game(ask: MakeAsk): Made | null {
  const words = ask.topic === 'other' ? wordsIn(ask.material).filter((w) => w.word.length < 22).slice(0, 8) : [];
  const questions = raceQuestions(ask);
  const all: { kind: InteractiveContent['kind']; make: () => Made }[] = [];
  if (words.length > 3) all.push({ kind: 'word-catch', make: () => ({ title: 'Game: catch the word', points: ['Catch the word that fits the meaning.'], content: { type: 'interactive', kind: 'word-catch', html: JSON.stringify(words), challenge: 'Catch 6 right words before you lose 3 lives.', tip: 'Read the meaning first. Then look only for that word.', style: 'game' }, say: 'Words will fall from the top. Move your basket under the one that fits the meaning.' }) });
  if (questions.length > 3) all.push({ kind: 'race', make: () => ({ title: 'Game: race to the finish', points: ['A right answer moves you forward.'], content: { type: 'interactive', kind: 'race', html: JSON.stringify(questions), challenge: 'Reach the finish before the other runner.', tip: 'A wrong answer costs you time, so read all four choices.', style: 'game' }, say: 'Each right answer moves you one step. The other runner never stops, so keep going.' }) });
  if (words.length > 2) all.push({ kind: 'word-match', make: () => ({ title: 'Game: match the words', points: ['Match each word with its meaning.'], content: { type: 'interactive', kind: 'word-match', html: JSON.stringify(words.slice(0, 5)), challenge: 'Match each word with its meaning.', tip: 'Start with the word you know best. The last ones are easier.', style: 'game' }, say: 'Tap a word, then tap its meaning.' }) });
  return (all.find((g) => !ask.used?.includes(g.kind)) ?? all[ask.seed % Math.max(1, all.length)])?.make() ?? null;
}

/* ---------- Code ---------- */
const OUT = '<div id="out"></div>';
const PRINT = "const print = (text) => { const p = document.createElement('p'); p.textContent = text; document.getElementById('out').append(p); };\n\n";
/** `wrong` is the line the student has to change; `right` is one good way to write it. */
interface Small { title: string; goal: string; page?: string; code: string; wrong: string; right: string; checks: [string, string][]; hints: [string, string, string] }
const small = (s: Small): CodeTask & { title: string } => ({ title: s.title, goal: s.goal, page: s.page ?? OUT, starter: s.code, solution: s.code.replace(s.wrong, () => s.right), checks: s.checks.map(([label, test], i) => ({ id: `c${i}`, label, test })), hints: s.hints });
const MATHS: Record<PracticeTopic, Small> = {
  'linear-equations': { title: 'Code it: an equation solver', goal: 'Write solve(a, b, c) so that it gives x for any equation ax + b = c.', code: `${PRINT}// Solve ax + b = c for x\nfunction solve(a, b, c) {\n  return 0; // Change this line\n}\n\nprint('2x + 3 = 11, so x = ' + solve(2, 3, 11));\nprint('5x - 10 = 0, so x = ' + solve(5, -10, 0));\n`, wrong: 'return 0; // Change this line', right: 'return (c - b) / a;', checks: [['2x + 3 = 11 gives 4', 'solve(2, 3, 11) === 4'], ['5x − 10 = 0 gives 2', 'solve(5, -10, 0) === 2'], ['4x + 1 = 3 gives 0.5', 'solve(4, 1, 3) === 0.5']], hints: ['Solve 2x + 3 = 11 on paper. What do you do first, and what do you do next?', 'First take b away from c. Then divide by a.', 'Use brackets, so the taking away happens first: (c - b) / ...'] },
  'simultaneous-equations': { title: 'Code it: two unknowns', goal: 'You know that x + y = sum and x − y = diff. Write findX and findY.', code: `${PRINT}// x + y = sum   and   x - y = diff\nfunction findX(sum, diff) {\n  return 0; // Add the two equations. What is left?\n}\nfunction findY(sum, diff) {\n  return sum - findX(sum, diff);\n}\n\nprint('x + y = 7 and x - y = 3');\nprint('x = ' + findX(7, 3) + ', y = ' + findY(7, 3));\n`, wrong: 'return 0; // Add the two equations. What is left?', right: 'return (sum + diff) / 2;', checks: [['7 and 3 give x = 5', 'findX(7, 3) === 5'], ['7 and 3 give y = 2', 'findY(7, 3) === 2'], ['10 and −4 give x = 3', 'findX(10, -4) === 3']], hints: ['Write the two equations under each other and add them. What happens to y?', 'You get 2x = sum + diff.', 'Now halve it: (sum + diff) / 2.'] },
  inequalities: { title: 'Code it: which numbers fit?', goal: 'Write fits(x) so that it is true when −2x < 6, and false when it is not.', code: `${PRINT}// Is -2x < 6 true for this x?\nfunction fits(x) {\n  return true; // Change this line\n}\n\nfor (let x = -5; x <= 2; x++) {\n  print(x + (fits(x) ? ' fits' : ' does not fit'));\n}\n`, wrong: 'return true; // Change this line', right: 'return -2 * x < 6;', checks: [['0 fits', 'fits(0) === true'], ['−4 does not fit', 'fits(-4) === false'], ['−3 does not fit, because 6 < 6 is false', 'fits(-3) === false']], hints: ['Put x = −4 into −2x. Is the answer less than 6?', 'A comparison like 3 < 5 is already true or false, so you can return it.', 'Return -2 * x < 6.'] },
  formulae: { title: 'Code it: turn a formula around', goal: 'The area of a triangle is A = b × h ÷ 2. Write heightOf(A, b) to find the height.', code: `${PRINT}// A = b * h / 2. Make h the subject.\nfunction heightOf(A, b) {\n  return 0; // Change this line\n}\n\nprint('Area 12 and base 6 give height ' + heightOf(12, 6));\n`, wrong: 'return 0; // Change this line', right: 'return (2 * A) / b;', checks: [['Area 12, base 6: height 4', 'heightOf(12, 6) === 4'], ['Area 10, base 5: height 4', 'heightOf(10, 5) === 4'], ['Area 9, base 4: height 4.5', 'heightOf(9, 4) === 4.5']], hints: ['Write A = b × h ÷ 2 on paper and get h alone.', 'Multiply both sides by 2 first. Then divide by b.', 'h = 2A ÷ b. In code, 2 times A is 2 * A.'] },
  graphs: { title: 'Code it: draw a line', goal: 'Write yAt(x) for the line y = 2x − 1. The page will draw it.', page: '<svg viewBox="-6 -6 12 12" width="260" height="260" style="border:1px solid #ccc"><path d="M-6 0H6M0 -6V6" stroke="#999" stroke-width="0.05"/><polyline id="line" fill="none" stroke="#2747e6" stroke-width="0.15"/></svg><div id="out"></div>', code: `${PRINT}// The line y = 2x - 1\nfunction yAt(x) {\n  return 0; // Change this line\n}\n\nlet points = '';\nfor (let x = -6; x <= 6; x++) {\n  points += x + ',' + -yAt(x) + ' ';\n}\ndocument.getElementById('line').setAttribute('points', points);\nprint('When x is 3, y is ' + yAt(3));\n`, wrong: 'return 0; // Change this line', right: 'return 2 * x - 1;', checks: [['When x is 0, y is −1', 'yAt(0) === -1'], ['When x is 3, y is 5', 'yAt(3) === 5'], ['When x is −2, y is −5', 'yAt(-2) === -5']], hints: ['Work out y for x = 3 on paper first.', 'In code, 2x is written with a star: 2 * x.', 'Return 2 * x - 1.'] },
  statistics: { title: 'Code it: find the mean', goal: 'Write mean(list) so that it gives the mean of any list of numbers.', code: `${PRINT}function mean(list) {\n  let total = 0;\n  for (const n of list) {\n    total = total + n;\n  }\n  return total; // This is only the total. What is missing?\n}\n\nprint('The mean of 4, 8 and 6 is ' + mean([4, 8, 6]));\n`, wrong: 'return total; // This is only the total. What is missing?', right: 'return total / list.length;', checks: [['4, 8, 6 gives 6', 'mean([4, 8, 6]) === 6'], ['10, 0 gives 5', 'mean([10, 0]) === 5'], ['One number, 7, gives 7', 'mean([7]) === 7']], hints: ['How do you turn a total into a mean?', 'Divide by how many numbers there are. The list knows how long it is.', 'list.length is the number of values. Use total / list.length.'] },
  'algebraic-fractions': { title: 'Code it: add two fractions', goal: 'Write addTop so that a/b + c/d becomes one fraction over b × d.', code: `${PRINT}// a/b + c/d = top / (b * d)\nfunction addTop(a, b, c, d) {\n  return a + c; // This is a common mistake. Fix it.\n}\n\nprint('1/2 + 1/3 = ' + addTop(1, 2, 1, 3) + '/' + 2 * 3);\n`, wrong: 'return a + c; // This is a common mistake. Fix it.', right: 'return a * d + c * b;', checks: [['1/2 + 1/3 has 5 on top', 'addTop(1, 2, 1, 3) === 5'], ['3/4 + 1/5 has 19 on top', 'addTop(3, 4, 1, 5) === 19'], ['2/3 + 2/3 has 12 on top', 'addTop(2, 3, 2, 3) === 12']], hints: ['Both fractions must have the same bottom, b × d. What does a/b become?', 'a/b becomes (a × d)/(b × d). Do the same for c/d.', 'Add the two new tops: a * d + c * b.'] },
  'word-problems': { title: 'Code it: the price of a pen', goal: 'Two bills have the same books but a different number of pens. Write penPrice to find what one pen costs.', code: `${PRINT}// 3 pens and 2 books cost Rs. 340\n// 5 pens and 2 books cost Rs. 420\nfunction penPrice(pens1, cost1, pens2, cost2) {\n  return 0; // Change this line\n}\n\nprint('One pen costs Rs. ' + penPrice(3, 340, 5, 420));\n`, wrong: 'return 0; // Change this line', right: 'return (cost2 - cost1) / (pens2 - pens1);', checks: [['3 for 340 and 5 for 420: Rs. 40', 'penPrice(3, 340, 5, 420) === 40'], ['1 for 100 and 4 for 175: Rs. 25', 'penPrice(1, 100, 4, 175) === 25']], hints: ['The books are the same in both bills. So why is the second bill bigger?', 'The extra money pays for the extra pens.', 'Divide the extra money by the number of extra pens.'] },
};
const js = (v: unknown) => JSON.stringify(v);
function code(ask: MakeAsk): (Made & { content: { type: 'code' } }) | null {
  const list: (CodeTask & { title: string })[] = [];
  if (ask.topic !== 'other') list.push(small(MATHS[ask.topic]));
  else {
    const words = wordsIn(ask.material).slice(0, 5);
    const quiz = makeQuestions(ask.material, ask.title, ask.seed + 9, 5).map((q) => ({ question: q.prompt, answer: q.options!.find((o) => o.id === q.correct![0])!.text }));
    if (words.length > 2)
      list.push(small({
        title: 'Code it: a word helper', goal: `Make a helper that explains the words of this lesson. Finish meaningOf(word).`,
        page: '<label for="word">Type a word</label> <input id="word"> <button id="go">Explain</button><p id="answer"></p>',
        code: `const words = {\n${words.map((w) => `  ${js(w.word.toLowerCase())}: ${js(w.meaning)},`).join('\n')}\n};\n\nfunction meaningOf(word) {\n  return 'I do not know that word yet.'; // Look in the list first\n}\n\ndocument.getElementById('word').value = ${js(words[0].word)};\ndocument.getElementById('go').onclick = () => {\n  const word = document.getElementById('word').value;\n  document.getElementById('answer').textContent = meaningOf(word);\n};\n`,
        wrong: "return 'I do not know that word yet.'; // Look in the list first", right: "return words[word.toLowerCase()] ?? 'I do not know that word yet.';",
        checks: [[`It explains “${words[1].word.toLowerCase()}”`, `meaningOf(${js(words[1].word.toLowerCase())}) === ${js(words[1].meaning)}`], [`Capital letters work too: “${words[0].word.toUpperCase()}”`, `meaningOf(${js(words[0].word.toUpperCase())}) === ${js(words[0].meaning)}`], ['An unknown word gets a kind answer', "meaningOf('zzz') === 'I do not know that word yet.'"]],
        hints: ['You can look something up in a list like this: words["name"].', 'word.toLowerCase() turns CAT into cat. Every word in the list is written in small letters.', 'Write: return words[word.toLowerCase()] ?? "...". The part after ?? is used when nothing is found.'],
      }));
    if (quiz.length > 2)
      list.push(small({
        title: 'Code it: mark a quiz', goal: 'This page asks questions about the lesson. Finish isRight, so it can tell a right answer from a wrong one.',
        page: '<p id="q" style="font-weight:600"></p><input id="mine" aria-label="Your answer"> <button id="go">Check</button><p id="answer"></p>',
        code: `const quiz = [\n${quiz.map((q) => `  { question: ${js(q.question)}, answer: ${js(q.answer)} },`).join('\n')}\n];\nlet now = 0;\n\n// Small and capital letters, and spaces at the ends, must not matter\nfunction isRight(typed, answer) {\n  return true; // Change this line\n}\n\nfunction show() {\n  document.getElementById('q').textContent = quiz[now].question;\n  document.getElementById('mine').value = '';\n}\ndocument.getElementById('go').onclick = () => {\n  const ok = isRight(document.getElementById('mine').value, quiz[now].answer);\n  document.getElementById('answer').textContent = ok ? 'Right!' : 'Not yet. Try again.';\n  if (ok) { now = (now + 1) % quiz.length; show(); }\n};\nshow();\n`,
        wrong: 'return true; // Change this line', right: 'return typed.trim().toLowerCase() === answer.trim().toLowerCase();',
        checks: [['The same word is right', "isRight('tea', 'tea') === true"], ['A different word is wrong', "isRight('rice', 'tea') === false"], ['“ TEA ” with spaces is right', "isRight(' TEA ', 'tea') === true"]],
        hints: ['Two texts are equal when a === b is true.', 'trim() takes away spaces at the ends. toLowerCase() makes every letter small.', 'Do both to typed and to answer, and compare them with ===.'],
      }));
  }
  const pick = list.find((c) => !ask.used?.includes(c.goal));
  if (!pick) return null;
  const { title, ...task } = pick;
  return { title, points: [task.goal], content: { type: 'code', ...task }, say: 'Now you write a little code. Change the marked line, press Run, and see if the checks turn green.' };
}

/* ---------- Projects ---------- */
/** What a project can use from a lesson: its facts, its words and questions about it. */
function sourceOf({ title, topic, material, seed }: Omit<MakeAsk, 'id'>): QuestSource {
  const maths = topic !== 'other';
  const words: Word[] = maths ? TOPICS[topic].formulaIds.map((id) => formulaById(id)!).map((f) => ({ word: f.name, meaning: `$${f.tex}$` })) : wordsIn(material).slice(0, 5);
  const points = maths ? [TOPICS[topic].idea.en, TOPICS[topic].why.en, TOPICS[topic].trap.rule.en] : material.split('\n').map((l) => l.trim()).filter((l) => l.length > 30 && !/^==/.test(l) && /[.!?]$/.test(l)).slice(0, 24);
  const questions = maths ? questionsFor([topic as PracticeTopic], seed + 60, 16, 'guided').filter((q) => q.kind === 'single') : makeQuestions(material, title, seed + 9, 9);
  return { title, topic, points, words, questions, seed };
}
/** A project with levels, made from the lesson itself. Nobody has to write code for it. */
export function questPlan(ask: Omit<MakeAsk, 'id'>, wish: { length?: QuestLength; style?: QuestStyle } = {}): ProjectPlan {
  const style = wish.style ?? styleFor(ask.title, ask.topic, ask.seed);
  const { title, brief, ...quest } = builtInQuest(sourceOf(ask), wish.length ?? 'medium', style);
  return planOf(quest, { id: `quest-${style}-${quest.length}`, title, brief, topic: ask.topic });
}
function project(ask: MakeAsk): Made {
  // The next project of a lesson is another kind of work.
  const styles = [styleFor(ask.title, ask.topic, ask.seed), 'design', 'teach', 'story', 'model'] as const;
  const plan = questPlan(ask, { ...ask.quest, style: ask.quest?.style ?? styles.find((s) => !ask.used?.some((u) => u.startsWith(`quest-${s}`))) ?? 'design' });
  return { title: `Project: ${plan.title[0].toLowerCase()}${plan.title.slice(1)}`.slice(0, 120), points: [plan.brief], content: { type: 'pbl', templateId: plan.id, brief: plan.brief, project: plan }, say: 'Here is something you can make with what you learned. It has levels. Finish one, and the next one opens.' };
}

/* ---------- Slides and quizzes asked for in class ---------- */
function slide({ title, material, seed, wish = '' }: MakeAsk): Made | null {
  const want = new Set((wish || title).toLowerCase().match(/\p{L}{4,}/gu)?.map((w) => w.slice(0, 6)) ?? []);
  const lines = material.split('\n').map((l) => l.trim()).filter((l) => l.length > 24 && !/^==/.test(l));
  const near = lines.map((l) => ({ l, n: [...want].filter((w) => l.toLowerCase().includes(w)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 4).map((x) => x.l);
  if (!near.length) return null;
  const name = wish ? wish[0].toUpperCase() + wish.slice(1, 70) : 'Look again';
  return { title: name, points: near, content: fromPoints({ title: name, points: near, page: 1 + (seed % 12) }), say: `Let us look at this once more. ${near[0]}` };
}
function quiz({ title, topic, material, seed }: MakeAsk): Made | null {
  const questions = topic === 'other' ? makeQuestions(material, title, seed + 21, 5) : questionsFor([topic as PracticeTopic], seed + 21, 5, 'standard');
  return questions.length ? { title: 'One more quiz', points: ['New questions about this lesson'], content: { type: 'quiz', questions }, say: 'Here are some new questions. Ask for a hint if you get stuck.' } : null;
}

const MAKERS: Record<Make, (ask: MakeAsk) => Made | null> = { slide, quiz, simulation, game, code, project };
/** One finished page, or null when the lesson has nothing to make it from. */
export function builtInMake(want: Make, ask: MakeAsk): Scene | null {
  const made = MAKERS[want](ask);
  return made && { id: ask.id, title: made.title, points: made.points, topic: ask.topic, status: 'ready', content: made.content, actions: [{ id: `${ask.id}-a0`, type: 'SPEAK', role: 'teacher', text: made.say }] };
}
/** What the outline calls each kind of page. */
export const PAGE_OF: Record<Make, { type: 'slide' | 'quiz' | 'interactive' | 'code' | 'pbl'; want?: 'simulation' | 'game' }> = { slide: { type: 'slide' }, quiz: { type: 'quiz' }, simulation: { type: 'interactive', want: 'simulation' }, game: { type: 'interactive', want: 'game' }, code: { type: 'code' }, project: { type: 'pbl' } };
/** Pages that need more than text: something to try, to play or to build. */
export const makeOf = (item: { type: string; want?: 'simulation' | 'game' }): Make | null => (item.type === 'interactive' ? item.want ?? 'simulation' : item.type === 'code' ? 'code' : item.type === 'pbl' ? 'project' : null);
