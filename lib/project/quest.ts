/** Projects without code: a path of levels. This file makes them, from an AI answer or from the lesson itself. */
import type { ProjectPlan, Quest, QuestIcon, QuestLength, QuestLevel, QuestStyle, QuestTask, QuizQuestion, TopicId } from '@/types';
import { seeded, shuffled, type Rng } from '@/lib/math/generators';

export const LENGTHS: Record<QuestLength, { name: string; note: string; minutes: number; levels: string }> = {
  quick: { name: 'Quick', note: '3 levels, about 10 minutes', minutes: 12, levels: '3 levels, with no upload' },
  medium: { name: 'Medium', note: '5 levels and one thing to show', minutes: 45, levels: '5 levels, with one upload near the end' },
  long: { name: 'Long', note: '8 levels over some days, with work to upload', minutes: 180, levels: '7 or 8 levels over some days, with uploads in 2 or 3 of them' },
};
export const STYLES: Record<QuestStyle, { name: string; note: string; ask: string }> = {
  challenge: { name: 'Challenge path', note: 'Small puzzles that get harder', ask: 'a path of puzzles about the lesson that get harder, with a real-life problem as the last level' },
  experiment: { name: 'Experiment', note: 'Test something at home and write what you see', ask: 'a safe experiment or a careful observation with things from a normal home or garden: guess, do, measure, explain' },
  model: { name: 'Build a model', note: 'Make it with paper, clay or things you have', ask: 'a model made by hand from paper, card, clay, leaves or other cheap things' },
  survey: { name: 'Survey', note: 'Ask people or count things, then draw a chart', ask: 'a small survey or count in the family, school or village, with a table, a hand-drawn chart and what it shows' },
  story: { name: 'Story or comic', note: 'Tell it as a story, a comic or a timeline', ask: 'a comic, a diary or a timeline drawn and written on paper that tells the lesson as a story' },
  design: { name: 'Poster', note: 'Design a page that explains the idea', ask: 'a poster or a one-page guide drawn by hand that explains the idea to someone younger' },
  teach: { name: 'Teach someone', note: 'Prepare and give a two-minute lesson', ask: 'a two-minute lesson that the student prepares and gives to a friend or someone in the family, with questions' },
};
const ICONS: QuestIcon[] = ['learn', 'words', 'play', 'think', 'plan', 'do', 'write', 'upload', 'show', 'boss'];
/** The rough parts of a task, as a model sends them. */
export interface RawTask { kind: Exclude<QuestTask['kind'], 'ask'>; prompt: string; why?: string; options: { text: string; right: boolean; why?: string }[]; pairs: { a: string; b: string }[]; items: (string | { text: string; bin: number })[]; bins: string[]; answer?: string; words?: string[] | number; steps: string[]; looksFor: string[]; accept: 'photo' | 'file' }
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Undefined when something is missing that the student needs to finish it. */
export function taskFrom(r: RawTask, id: string): QuestTask | undefined {
  const base = { id, prompt: r.prompt, ...(r.why ? { why: r.why } : {}) };
  if (r.kind === 'choose') return r.options.length > 1 && r.options.filter((o) => o.right).length === 1 ? { ...base, kind: 'choose', options: r.options } : undefined;
  if (r.kind === 'match') { const pairs = r.pairs.filter((p, i, l) => l.findIndex((x) => same(x.a, p.a) || same(x.b, p.b)) === i); return pairs.length > 2 ? { ...base, kind: 'match', pairs: pairs.slice(0, 5) } : undefined; }
  if (r.kind === 'order') { const items = [...new Set(r.items.map((i) => (typeof i === 'string' ? i : i.text)))]; return items.length > 2 ? { ...base, kind: 'order', items: items.slice(0, 6) } : undefined; }
  if (r.kind === 'sort') { const items = r.items.flatMap((i) => (typeof i === 'string' ? [] : [{ text: i.text, bin: i.bin as 0 | 1 }])); return r.bins.length === 2 && items.length > 2 && new Set(items.map((i) => i.bin)).size === 2 ? { ...base, kind: 'sort', bins: [r.bins[0], r.bins[1]], items } : undefined; }
  if (r.kind === 'fill') {
    const answer = r.answer ?? '';
    const words = Array.isArray(r.words) ? [...new Set(r.words)] : [];
    if (!answer || !/_{2,}|\.{4,}/.test(r.prompt)) return undefined;
    const all = words.some((w) => same(w, answer)) ? words : [...words, answer];
    return all.length > 2 ? { ...base, prompt: r.prompt.replace(/_{2,}|\.{4,}/, '___'), kind: 'fill', answer: all.find((w) => same(w, answer))!, words: all.slice(0, 5).includes(all.find((w) => same(w, answer))!) ? all.slice(0, 5) : [...all.slice(0, 4), all.find((w) => same(w, answer))!] } : undefined;
  }
  if (r.kind === 'do') return r.steps.length ? { ...base, kind: 'do', steps: r.steps } : undefined;
  if (r.kind === 'write') return { ...base, kind: 'write', looksFor: r.looksFor.length ? r.looksFor : ['It answers the question in your own words.'], words: typeof r.words === 'number' ? Math.min(150, Math.max(8, r.words)) : 25 };
  return { ...base, kind: 'upload', looksFor: r.looksFor.length ? r.looksFor : ['It shows your own work.', 'It is clear enough to read.'], accept: r.accept };
}
const iconOf = (icon: string | undefined, tasks: QuestTask[], last: boolean): QuestIcon => (ICONS.includes(icon as QuestIcon) ? (icon as QuestIcon) : tasks.some((t) => t.kind === 'upload') ? 'upload' : tasks.some((t) => t.kind === 'do') ? 'do' : tasks.some((t) => t.kind === 'write') ? 'write' : last ? 'boss' : tasks[0].kind === 'match' ? 'words' : 'play');
/** Checks and tidies the levels of a model. Undefined when too little is left. */
export function questFrom(a: { length?: QuestLength; style?: QuestStyle; levels: { title: string; goal: string; icon?: string; tasks: RawTask[] }[] }, wish: { length?: QuestLength; style?: QuestStyle } = {}): Quest | undefined {
  const quick = wish.length === 'quick';
  let levels = a.levels.flatMap((l, i): QuestLevel[] => {
    // A quick project has nothing to upload.
    const tasks = l.tasks.filter((t) => !quick || t.kind !== 'upload').flatMap((t, k) => taskFrom(t, `l${i}t${k}`) ?? []);
    return tasks.length ? [{ id: `l${i}`, title: l.title || `Level ${i + 1}`, goal: l.goal, icon: iconOf(l.icon, tasks, i === a.levels.length - 1), tasks }] : [];
  });
  if (levels.length < 2) return undefined;
  if (quick && levels.length > 4) levels = [...levels.slice(0, 3), levels.at(-1)!];
  const length = wish.length ?? a.length ?? (levels.length < 4 ? 'quick' : levels.length < 7 ? 'medium' : 'long');
  // The work of a longer project is shown and checked at least once.
  if (length !== 'quick' && !levels.some((l) => l.tasks.some((t) => t.kind === 'upload'))) levels.push({ id: 'show', title: 'Show your work', goal: 'Take a photo of what you made.', icon: 'upload', tasks: [{ id: 'show-photo', kind: 'upload', accept: 'photo', prompt: 'Take a clear photo of the thing you made in this project.', looksFor: ['It shows your own work.', 'The main idea of the lesson can be seen in it.'] }] });
  return { length, style: wish.style ?? a.style ?? 'challenge', levels };
}
export const planOf = (quest: Quest, rest: { id: string; title: string; brief: string; topic: TopicId; minutes?: number }): ProjectPlan => ({ minutes: LENGTHS[quest.length].minutes, ...rest, quest, questions: [], plan: quest.levels.map((l) => l.title), checks: [], hints: {}, files: [] });

/* ---------- Without an AI model ---------- */
export interface QuestSource { title: string; topic: TopicId; points: string[]; words: { word: string; meaning: string }[]; questions: QuizQuestion[]; seed: number }
interface Work { title: string; brief: string; order: string[]; plan: string[]; sketch: string; make: string[]; proof: string; looks: string[]; better: string[]; show: string }
const WORK: Record<QuestStyle, (t: string) => Work> = {
  design: (t) => ({ title: `Poster: ${t}`, brief: `Learn the main ideas of “${t}”, then draw a poster that explains it to a student in Grade 7.`, order: ['Choose the one idea the poster must show', 'Draw a small sketch in pencil', 'Draw the big picture and write the labels', 'Colour it and check every word'], plan: ['Take one sheet of paper. Fold it in half to find the middle.', 'Write the title at the top in big letters.', 'Choose three things from the lesson that must be on it.', 'Mark with a pencil where each one goes.'], sketch: 'Take a photo of your pencil sketch.', make: ['Draw the main picture in the middle, large.', 'Write a short label for each part.', 'Join parts that belong together with arrows.', 'Add one surprising fact in a box.'], proof: 'Take a photo of the finished poster.', looks: ['The title says what it is about.', 'At least three parts have a label.', 'Arrows or numbers show what comes first.', 'The words can be read in the photo.'], better: ['Show it to someone for ten seconds, then hide it.', 'Ask: what was it about? What do you remember?', 'Change the one thing that they did not understand.'], show: 'What is the most important thing on your poster, and why did you put it there?' }),
  model: (t) => ({ title: `Build a model: ${t}`, brief: `Learn how “${t}” works, then build a small model of it from paper, card or things you find at home.`, order: ['Choose what the model must show', 'Collect paper, card, glue and other things', 'Build the biggest part first', 'Add labels so that others understand it'], plan: ['Write down which parts of the lesson your model must show.', 'Find something at home for each part: a bottle top, a leaf, a box, string.', 'Draw how the parts sit together.', 'Ask at home before you use scissors, glue or anything that is not yours.'], sketch: 'Take a photo of your drawing and the things you collected.', make: ['Put the biggest part in the middle.', 'Fix the other parts around it.', 'Write a small label for each part and stick it on.', 'If something moves or flows, show it with an arrow or a string.'], proof: 'Take a photo of the finished model from the front.', looks: ['The main parts are there.', 'The parts have labels.', 'It shows how the parts work together.', 'It is your own work.'], better: ['Explain the model to someone without looking at your notes.', 'Which part was hard to explain? Look it up again.', 'Repair or add one thing.'], show: 'What does your model show well, and what is different in real life?' }),
  experiment: (t) => ({ title: `Test it: ${t}`, brief: `Use what you know about “${t}” to look closely at something real, write down what you see and explain it.`, order: ['Ask a question you can test', 'Guess what will happen', 'Do it and write what you see', 'Say if the guess was right, and why'], plan: ['Write one question about this topic that you can answer by looking, counting or measuring.', 'Write your guess.', 'Choose what stays the same and the one thing that you change.', 'Use only safe things. Ask an adult first. No fire, no medicine, no mains electricity.'], sketch: 'Take a photo of your question, your guess and your empty table.', make: ['Look, count or measure at least three times.', 'Write every result in the table at once, also the strange ones.', 'Take a picture or draw what you see.', 'Clean up and put everything back.'], proof: 'Take a photo of your results and your setup.', looks: ['The question can be read.', 'There are at least three results.', 'The results have units or clear words.', 'There is a sentence about what they show.'], better: ['Look for the result that surprised you.', 'Do that one again.', 'Write one thing that could have gone wrong.'], show: 'Was your guess right? Explain it with an idea from the lesson.' }),
  survey: (t) => ({ title: `Ask people: ${t}`, brief: `Ask or count something about “${t}” around you, draw a chart by hand and say what it shows.`, order: ['Choose one clear question', 'Ask at least ten people, or count at least ten things', 'Put the results in a table', 'Draw a chart and say what it shows'], plan: ['Write one question about this topic with 3 or 4 possible answers.', 'Draw a table with one row for each answer.', 'Decide whom you ask, or where you count.', 'Ask politely, and do not write any names.'], sketch: 'Take a photo of your question and your empty table.', make: ['Ask at least ten people, or count at least ten things.', 'Make one small line in the table for each answer.', 'Add up each row.', 'Draw a bar chart. Write a title, and a number on every bar.'], proof: 'Take a photo of the table and the chart.', looks: ['There are at least ten answers or counts.', 'The chart has a title.', 'The bars match the numbers in the table.', 'Every bar has a name.'], better: ['Check that the numbers add up to all the people you asked.', 'Look at the tallest and the shortest bar.', 'Write one sentence for each of them.'], show: 'What did you find out, and what surprised you?' }),
  story: (t) => ({ title: `Comic: ${t}`, brief: `Turn “${t}” into a comic with six pictures. The facts must be right, the rest is up to you.`, order: ['Choose who or what tells the story', 'Write what happens in six short lines', 'Draw one picture for each line', 'Check the facts with the lesson'], plan: ['Fold a sheet of paper into six boxes.', 'Choose your main character: a person, an animal, or even a drop of water.', 'Write one line for each box: start, middle, end.', 'Mark the boxes where a fact from the lesson comes in.'], sketch: 'Take a photo of your six lines.', make: ['Draw one picture in each box.', 'Write what they say in speech bubbles.', 'Put at least three facts from the lesson into the story.', 'Give the comic a title.'], proof: 'Take a photo of the whole comic.', looks: ['There are about six pictures in order.', 'At least three facts from the lesson are in it.', 'The facts are right.', 'The words can be read.'], better: ['Let someone read it without your help.', 'Ask which facts they learned.', 'Make one box clearer.'], show: 'Which facts from the lesson are in your story? Write them down.' }),
  teach: (t) => ({ title: `Teach it: ${t}`, brief: `You are the teacher now. Prepare two minutes about “${t}” and teach a friend or someone at home.`, order: ['Choose the three things they must know', 'Find an example they know from home', 'Teach it in two minutes', 'Ask them two questions'], plan: ['Write the three most important things from the lesson, in your own words.', 'Find one example from daily life.', 'Draw one picture that helps you to explain.', 'Write two questions to ask at the end.'], sketch: 'Take a photo of your notes and your picture.', make: ['Practise alone and take the time. Two minutes is enough.', 'Teach a friend or someone at home.', 'Let them ask you something.', 'Ask your two questions.'], proof: 'Take a photo of your notes and your drawing after the lesson, with their two answers on it. No faces, please.', looks: ['Three main points are written.', 'There is a drawing or an example.', 'The two questions and the answers are there.', 'The facts are right.'], better: ['What was hard to explain?', 'Read that part of the lesson again.', 'Explain it once more, in a new way.'], show: 'What did they ask you? How did you answer?' }),
  challenge: (t) => ({ title: `Challenge path: ${t}`, brief: `Small puzzles about “${t}” that get harder. Every level gives you stars.`, order: ['Read the question slowly', 'Say what you know and what you want to find', 'Try one step', 'Check if the answer makes sense'], plan: ['Take one page of your book for this path.', 'Write the three facts or rules from the lesson that you need most.', 'Mark the one you are least sure about.'], sketch: 'Take a photo of your three facts or rules.', make: ['Make up two questions about this lesson yourself, one easy and one hard.', 'Write the full answer to each on another page.', 'Give the questions to a friend, or answer them yourself tomorrow.'], proof: 'Take a photo of your two questions with their full answers.', looks: ['There are two questions about the lesson.', 'Each one has a full answer.', 'The answers are right.', 'The steps can be followed.'], better: ['Look at the question that took the longest.', 'Write a hint for it that does not give the answer away.'], show: 'Which question of yours was the hardest? Write how to solve it, step by step.' }),
};
/** A style that suits the subject, for a project nobody chose a style for. */
export function styleFor(title: string, topic: TopicId, seed = 0): QuestStyle {
  if (topic === 'statistics' || /survey|average|data|population|market|money|business|opinion/i.test(title)) return 'survey';
  if (topic !== 'other') return seed % 2 ? 'teach' : 'challenge';
  if (/war|king|kingdom|history|colon|independ|ancient|empire|story|poem|novel|legend/i.test(title)) return seed % 2 ? 'story' : 'design';
  if (/cell|atom|heart|volcano|solar|planet|bridge|lung|eye|dna|skeleton|flower|earthquake|mountain/i.test(title)) return 'model';
  if (/photosynthesis|plant|water|acid|magnet|light|sound|heat|force|density|evaporat|weather|seed|soil/i.test(title)) return 'experiment';
  return (['design', 'teach', 'story'] as const)[seed % 3];
}
/** Sentences of a lesson with one of their own words taken out. */
export function gapsIn(points: string[], rand: Rng): QuestTask[] {
  return points.flatMap((p, i): QuestTask[] => {
    const hit = [...p.matchAll(/\b\p{Ll}{6,14}\b/gu)].map((m) => m[0]).filter((x) => p.split(x).length === 2).sort((a, b) => b.length - a.length)[0];
    if (!hit || p.length > 170 || /\$/.test(p)) return [];
    const others = shuffled(rand, [...new Set(points.filter((x) => x !== p).join(' ').match(/\b\p{Ll}{6,14}\b/gu) ?? [])].filter((x) => x.slice(0, 4) !== hit.slice(0, 4) && !p.includes(x))).slice(0, 3);
    return others.length > 1 ? [{ id: `gap${i}`, kind: 'fill', prompt: p.replace(hit, '___'), answer: hit, words: shuffled(rand, [hit, ...others]), why: p }] : [];
  });
}
export function builtInQuest(src: QuestSource, length: QuestLength, style: QuestStyle): Quest & { title: string; brief: string } {
  const rand = seeded(src.seed + 3);
  const w = WORK[style](src.title);
  const asks = src.questions.filter((q) => q.kind === 'single' && q.options && q.correct?.length === 1).map((q, i): QuestTask => ({ id: `q${i}`, kind: 'choose', prompt: q.prompt, why: q.explanation.split('\n')[0], options: q.options!.map((o) => ({ text: o.text, right: q.correct!.includes(o.id), ...(o.why ? { why: o.why } : {}) })) }));
  const words = src.words.filter((x) => x.meaning.length < 120).slice(0, 5);
  const match: QuestTask[] = words.length > 2 ? [{ id: 'match', kind: 'match', prompt: 'Join each word with its meaning.', pairs: words.map((x) => ({ a: x.word, b: x.meaning })) }] : [];
  const gaps = gapsIn(src.points, rand);
  const order: QuestTask = { id: 'order', kind: 'order', prompt: 'What comes first? Put the plan in order.', items: w.order };
  const take = (n: number, ...from: QuestTask[][]) => { const out: QuestTask[] = []; for (const list of from) while (out.length < n && list.length) out.push(list.shift()!); return out; };
  const level = (id: string, icon: QuestIcon, title: string, goal: string, tasks: QuestTask[]): QuestLevel => ({ id, icon, title, goal, tasks });
  const recall: QuestTask = { id: 'recall', kind: 'write', prompt: `Without looking: what is “${src.title}” about? Write it for a friend who missed the class.`, looksFor: ['It says what it is.', 'It has at least two facts from the lesson.', 'It is in your own words.'], words: 20 };
  const first = level('start', 'learn', 'Warm up', 'What do you still know from the lesson?', [...take(length === 'quick' ? 3 : 4, asks, gaps)]);
  const second = level('words', 'words', 'Words and facts', 'Use the words of this lesson.', [...match, ...take(2, gaps, asks)]);
  const plan = level('plan', 'plan', 'Make a plan', 'Good work starts on paper.', [order, { id: 'plan', kind: 'do', prompt: 'Now do it for real. Tick each step.', steps: w.plan }]);
  const make = level('make', 'do', 'Make it', 'Take your time. You can close this and come back.', [{ id: 'make', kind: 'do', prompt: w.brief, steps: w.make }]);
  const proof = level('proof', 'upload', 'Show it', 'Upload your work and get an answer.', [{ id: 'proof', kind: 'upload', accept: 'photo', prompt: w.proof, looksFor: w.looks }]);
  const boss = level('boss', 'boss', 'Last level', 'Everything together.', [...take(3, asks, gaps), { id: 'show', kind: 'write', prompt: w.show, looksFor: ['It answers the question.', 'It uses an idea from the lesson.'], words: 20 }]);
  const levels = length === 'quick' ? [first, second, level('boss', 'boss', 'Last level', 'Say it in your own words.', [...take(2, asks, gaps), recall])]
    : length === 'medium' ? [first, second, plan, { ...make, tasks: [...make.tasks, ...proof.tasks], icon: 'upload' as const, title: 'Make it and show it' }, boss]
    : [first, second, plan, level('sketch', 'upload', 'Show your plan', 'A short look before the big work.', [{ id: 'sketch', kind: 'upload', accept: 'photo', prompt: w.sketch, looksFor: ['The plan can be read.', 'It says what you will make.'] }]), make, proof, level('better', 'think', 'Make it better', 'The best work has a second version.', [{ id: 'better', kind: 'do', prompt: 'Test it with a real person.', steps: w.better }, { id: 'change', kind: 'write', prompt: 'What did you change, and why?', looksFor: ['It names one real change.', 'It says why it is better.'], words: 12 }]), boss];
  return { title: w.title, brief: length === 'quick' ? `Three short levels about “${src.title}”. Learn it, use its words, and say it in your own words.` : w.brief, length, style, levels: levels.filter((l) => l.tasks.length) };
}

/** Stars for a level: three without a mistake, two with one or two, otherwise one. */
export const starsFor = (mistakes: number): 1 | 2 | 3 => (mistakes === 0 ? 3 : mistakes < 3 ? 2 : 1);
export const taskPoints = (t: QuestTask) => (t.kind === 'upload' ? 30 : t.kind === 'do' || t.kind === 'write' ? 20 : 10);
