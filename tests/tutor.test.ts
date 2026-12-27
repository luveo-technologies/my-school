import type { Scene } from '../types/index.ts';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { test } from 'node:test';

// The app imports with "@/..." and without file endings. Teach Node to do the same.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes('node_modules')) return next(specifier, context);
    const base = specifier.startsWith('@/') ? path.join(root, specifier.slice(2)) : specifier.startsWith('.') && context.parentURL?.startsWith('file:') ? path.join(path.dirname(fileURLToPath(context.parentURL)), specifier) : null;
    if (base && !existsSync(base)) for (const end of ['.ts', '.tsx', '/index.ts']) if (existsSync(base + end)) return next(pathToFileURL(base + end).href, context);
    return next(base ? pathToFileURL(base).href : specifier, context);
  },
});
const { builtInTranslate } = await import('../lib/tutor/translate.ts');
const { builtInDoctor } = await import('../lib/tutor/doctor.ts');
const { builtInStartKit } = await import('../lib/tutor/start-kit.ts');
const { builtInOutline, builtInScene } = await import('../lib/tutor/outline.ts');
const { builtInReply } = await import('../lib/tutor/reply.ts');
const { generalOutline, generalScene, makeQuestions, wordsIn } = await import('../lib/tutor/general.ts');
const { guessTopic } = await import('../lib/content/topics.ts');
const { makeProblem, kindsOf, PRACTICE_TOPICS } = await import('../lib/math/generators.ts');
const { topicOfQuestion } = await import('../lib/content/topics.ts');
const { checkAnswer } = await import('../lib/math-verify.ts');
const { searchWords } = await import('../lib/ai/wiki.ts');
const { cleanTitle } = await import('../lib/tutor/outline.ts');
const { renewCourse } = await import('../lib/content/deck.ts');
const { planWish } = await import('../lib/tutor/plan-chat.ts');
const { questPlan } = await import('../lib/content/make.ts');
const { LENGTHS, questFrom, starsFor, STYLES, styleFor, taskPoints } = await import('../lib/project/quest.ts');
const { arrange, whatTitle } = await import('../lib/tutor/plan.ts');
const { toSpeech } = await import('../lib/math/plain.ts');
const { TOPIC_NAMES } = await import('../lib/config.ts');
const { isWorking, localReply, wantsFact } = await import('../lib/tutor/helpers.ts');
const katex = (await import('katex')).default;

const stories: [string, string[]][] = [
  ['3 pens and 2 books cost Rs. 340. 5 pens and 2 books cost Rs. 420. Find the price of one pen.', ['3p + 2b = 340', '5p + 2b = 420']],
  ['A three-wheeler charges Rs. 100 to start and Rs. 80 for every kilometre. Amali paid Rs. 580. How far did she go?', ['100 + 80k = 580']],
  ['Nimal is 4 years older than his sister. Their ages add up to 26. How old is his sister?', ['a + a + 4 = 26']],
  ['A garden is 6 m longer than it is wide. Its perimeter is 52 m. Find the width.', ['2(w + w + 6) = 52']],
  ['The sum of two numbers is 20. Their difference is 4. Find the numbers.', ['x + y = 20', 'x - y = 4']],
  ['Three times a number plus 5 is 26. Find the number.', ['3x + 5 = 26']],
];
for (const [text, equations] of stories)
  test(`translates: ${text.slice(0, 40)}`, () => {
    const r = builtInTranslate(text);
    assert.deepEqual(r.data.equations, equations);
    assert.equal(r.verification.status, 'verified');
    assert.ok(r.data.chips.some((c) => c.role === 'asked') && r.data.chips.some((c) => c.role === 'given'));
  });
test('translates its own practice questions, or says it cannot', () => {
  for (let kind = 0; kind < kindsOf('word-problems'); kind++)
    for (let seed = 1; seed < 30; seed++) {
      const p = makeProblem('word-problems', seed, kind);
      const r = builtInTranslate(p.text);
      assert.ok(r.data.equations.length, p.text);
      assert.equal(checkAnswer(r.verification.computed ?? '', p.mode, p.statement, p.answer)?.correct, true, `${p.text} -> ${r.data.equations} ${r.verification.computed}`);
    }
  assert.match(builtInTranslate('A frog sits on a leaf and sings.').data.note ?? '', /AI key/);
});
test('names the topic of its own questions', () => {
  const wrong: string[] = [];
  for (const topic of PRACTICE_TOPICS) for (let k = 0; k < kindsOf(topic); k++) for (let s = 1; s < 8; s++) {
    const p = makeProblem(topic, s, k);
    if (topicOfQuestion(p.text) !== topic) wrong.push(`${p.text} -> ${topicOfQuestion(p.text)}`);
  }
  assert.deepEqual(wrong, []);
});
test('hint four is the only one that gives the answer', () => {
  for (const topic of PRACTICE_TOPICS) for (let k = 0; k < kindsOf(topic); k++) for (let s = 1; s < 25; s++) {
    const p = makeProblem(topic, s, k);
    for (const h of p.hints.slice(0, 3)) assert.ok(!h.includes(`$${p.answerTex}$`), `${p.text}: ${h}`);
  }
  const kit = builtInStartKit('Solve 3(x + 2) = 15');
  assert.equal(kit.data.hints.length, 4);
  assert.ok(!kit.data.hints.slice(0, 3).some((h) => h.includes('x = 3$')));
});
test('doctor keeps to the promised shape', () => {
  const r = builtInDoctor({ question: 'Solve 2x + 3 = 11', working: ['2x = 14', 'x = 7'], tier: 'T2', weak: { 'linear-equations': 3 }, seed: 4 });
  assert.equal(r?.data.firstErrorStep, 1);
  assert.equal(r?.verification.status, 'verified');
  assert.match(r!.data.explanation, /3 times/);
  assert.ok(r!.data.explanation.split(/(?<=[.?!])\s/).length <= 4);
  assert.ok(r!.data.similarQuestion.text && r!.data.similarQuestion.answer);
});
test('every page of every built-in course is sound', () => {
  const scenes: Scene[] = [];
  for (const topic of ['fractions', 'linear equation', 'simultaneous', 'inequality', 'formula', 'graph', 'mean', 'word problem'])
    for (const pace of ['guided', 'standard', 'challenge'] as const) {
      const o = builtInOutline({ prompt: `Teach me ${topic}`, pace, interactive: true, material: '', seed: 3 });
      assert.ok(o.items.length >= 3);
      scenes.push(...o.items.map((i) => builtInScene(i, { topic: o.topic, pace, seed: 3, material: '' })));
    }
  for (const scene of scenes) {
    assert.ok(scene.actions.length, scene.title);
    const c = scene.content!;
    if (c.type === 'slide') {
      const ids = c.elements.map((e) => e.id);
      assert.equal(new Set(ids).size, ids.length);
      for (const a of scene.actions) if (a.type === 'SPOTLIGHT' || a.type === 'LASER_POINT') assert.ok(ids.includes(a.elementId), `${scene.id} ${a.elementId}`);
      for (const e of c.elements) {
        assert.ok(e.x >= 0 && e.y >= 0 && e.x + e.w <= 1000 && e.y + e.h <= 563, `${scene.id} ${e.id} leaves the page`);
        if (e.type === 'formula') katex.renderToString(e.tex, { throwOnError: true });
        if (e.type === 'text') for (const m of e.text.matchAll(/\$([^$]+)\$/g)) katex.renderToString(m[1], { throwOnError: true });
      }
    }
    if (c.type === 'quiz')
      for (const q of c.questions) {
        for (const text of [q.prompt, q.explanation, ...q.hints, ...(q.options ?? []).flatMap((o) => [o.text, o.why ?? ''])]) for (const m of text.matchAll(/\$([^$]+)\$/g)) katex.renderToString(m[1], { throwOnError: true });
        if (q.kind === 'short') assert.equal(checkAnswer(q.answer!, q.answerMode!, q.statement!, q.answer!)?.correct, true);
        else assert.ok(q.correct!.length && q.correct!.every((k) => q.options!.some((o) => o.id === k)));
      }
  }
});
test('a subject without notes or an explicit search does not invent placeholder pages', () => {
  const plan = builtInOutline({ prompt: 'Photosynthesis in 1HR?', pace: 'guided', interactive: true, material: '', seed: 3 });
  assert.deepEqual(plan.items, []);
  assert.equal(plan.title, 'Photosynthesis');
});
test('replies stay on the topic', () => {
  const ctx = { topic: 'linear-equations' as const, title: 'x', points: ['a'], turn: 0 };
  assert.match(builtInReply({ ...ctx, text: 'why do we do both sides?' })[0].text, /balance/);
  assert.match(builtInReply({ ...ctx, text: 'what does coefficient mean?' })[0].text, /multiplies a letter/);
  assert.ok(!builtInReply({ ...ctx, text: 'solve 2x + 3 = 11' }).some((t) => t.text.includes('x = 4')));
});

const TEXT = `Photosynthesis is how plants make food from sunlight. It happens in the leaves of the plant. Plants take in carbon dioxide from the air through tiny holes. The roots take water from the soil and send it to the leaves.
== The reaction ==
Chlorophyll is a green pigment that catches light in the leaf. The energy from the light splits the water into hydrogen and oxygen. The plant joins the hydrogen with carbon dioxide to build a sugar called glucose. The oxygen leaves the plant through the holes in the leaf.
== History ==
Jan Ingenhousz showed in 1779 that plants need light to make oxygen. Before that, people thought the food of a plant came from the soil alone. In 1961 Melvin Calvin won a prize for the steps that turn carbon into sugar.
== References ==
This line must never reach a lesson because it is only a reference list.
== Key words ==
Glucose: A simple sugar that stores energy
Stomata: Tiny holes in a leaf that let gases in and out
Pigment: A material that gives something its colour`;
test('a text on any subject becomes a whole lesson', () => {
  for (const pace of ['guided', 'standard', 'challenge'] as const) {
    const items = generalOutline({ title: 'Photosynthesis', text: TEXT, pace, interactive: true, seed: 5, credit: 'Shortened from somewhere.' })!;
    assert.ok(items.some((i) => i.type === 'quiz') && items.some((i) => i.type === 'slide'));
    // With no activity request, the fallback keeps useful notes without forcing
    // a game, project, quiz or summary into a fixed agenda.
    const plan = builtInOutline({ prompt: 'Photosynthesis', pace, interactive: true, material: TEXT, seed: 5 }).items;
    // Check every page, including quizzes and slide-shaped recap pages. A plain
    // prompt must not inherit the fallback's quiz or summary candidates.
    assert.ok(plan.every((i) => i.type === 'slide'), `${pace}: fallback added an activity`);
    assert.ok(plan.every((i) => i.make?.page !== 'recap' && !/^(?:what to remember|summary|recap)\b/i.test(i.title)), `${pace}: fallback added a recap`);
    for (const item of plan) assert.notEqual(builtInScene(item, { topic: 'other', pace, seed: 5, material: TEXT }).content, undefined);
    const plain = builtInOutline({ prompt: 'Photosynthesis', pace, interactive: false, material: TEXT, seed: 5 }).items;
    assert.ok(plain.every((i) => i.type === 'slide'));
    assert.ok(plain.every((i) => i.make?.page !== 'recap' && !/^(?:what to remember|summary|recap)\b/i.test(i.title)));
    assert.equal(plain.filter((i) => i.type === 'pbl').length, 0);
    assert.ok(!JSON.stringify(items).includes('reference list'));
    for (const item of items) {
      const scene = generalScene(item, { seed: 5, material: TEXT });
      const c = scene.content!;
      if (c.type === 'slide') for (const e of c.elements) assert.ok(e.x + e.w <= 1000 && e.y + e.h <= 563, `${item.title} ${e.id}`);
      if (c.type === 'quiz') for (const q of c.questions) {
        assert.equal(new Set(q.options!.map((o) => o.text)).size, 4, q.prompt);
        assert.equal(q.correct!.length, 1);
        const right = q.options!.find((o) => o.id === q.correct![0])!.text;
        assert.ok(!q.prompt.includes(right), q.prompt);
        assert.ok(!q.hints.slice(0, 3).some((h) => h.includes(right)), 'a hint gives the answer');
      }
    }
  }
  const requested = builtInOutline({ prompt: 'Photosynthesis with a quiz, a game, a simulation, a project and a summary', pace: 'guided', interactive: true, material: TEXT, seed: 5 }).items;
  for (const kind of ['quiz', 'game', 'simulation', 'pbl']) assert.ok(requested.some((item) => item.type === kind || item.want === kind), `requested ${kind}`);
  assert.ok(requested.some((item) => /^What to remember/.test(item.title)), 'a requested summary is kept');
  assert.equal(requested[0].title, 'What is photosynthesis?', 'activity words do not leak into the title');
  for (const item of requested) assert.notEqual(builtInScene(item, { topic: 'other', pace: 'guided', seed: 5, material: TEXT }).content, undefined);
  assert.ok(makeQuestions(TEXT, 'Photosynthesis', 9, 8).length >= 3);
  // Short notes still give a quiz, with four different choices and one right answer.
  const notes = '# The human heart\nThe heart is a muscle that pumps blood around the body. It has four chambers. The two upper chambers are called atria. The two lower chambers are called ventricles.\n# Blood vessels\nArteries carry blood away from the heart. Veins carry blood back to the heart. Capillaries are tiny vessels where oxygen moves into the cells. Valves stop the blood from flowing backwards.\n# Keeping it healthy\nRegular exercise makes the heart stronger. Smoking damages the walls of the arteries. A diet with less salt lowers the pressure of the blood.';
  for (let seed = 1; seed < 30; seed++) {
    const quiz = makeQuestions(notes, 'The human heart', seed, 5);
    assert.ok(quiz.length >= 3, `seed ${seed} gave ${quiz.length}`);
    for (const q of quiz) assert.equal(new Set(q.options!.map((o) => o.text)).size, 4);
  }
  assert.equal(generalOutline({ title: 'x', text: 'Too short.', pace: 'guided', interactive: true, seed: 1 }), null);
});
test('other subjects are not taken for maths', () => {
  for (const p of ['History of Kandy', 'Languages of Sri Lanka', 'The Bronze Age', 'Chemical equations', 'Mountain ranges', 'Gender inequality', 'What does democracy mean?', 'Data storage', 'My favourite subject']) assert.equal(guessTopic(p), 'other', p);
  for (const p of ['Adding fractions', 'Solve equations', 'The mean of a list', 'Line graphs', 'Changing the subject of a formula', 'Turning a story into an equation', 'Inequalities']) assert.notEqual(guessTopic(p), 'other', p);
});
test('built-in maths plans add a project only when the student requests it', () => {
  for (const topic of PRACTICE_TOPICS) for (const interactive of [true, false]) {
    const { items } = builtInOutline({ prompt: TOPIC_NAMES[topic].en, pace: 'guided', interactive, material: '', seed: 3 });
    assert.equal(items.filter((i) => i.type === 'pbl').length, 0, `${topic} ${interactive}`);
    assert.ok(items.every((i) => i.type === 'slide' && i.make?.page !== 'play' && i.make?.page !== 'quiz' && i.make?.page !== 'recap'), `${topic} does not force an activity or recap`);
    assert.ok(items.every((i) => !/^(?:what to remember|summary|recap)\b/i.test(i.title)), `${topic} does not force a recap`);
    const requested = builtInOutline({ prompt: `${TOPIC_NAMES[topic].en} with a project`, pace: 'guided', interactive, material: '', seed: 3 });
    assert.equal(requested.items.filter((i) => i.type === 'pbl').length, 1, `${topic} ${interactive} requested`);
  }
});
test('built-in maths plans keep every explicitly requested activity', () => {
  const { items } = builtInOutline({ prompt: 'Linear equations with a quiz, a simulation, a game, a project and a summary', pace: 'guided', interactive: true, material: '', seed: 3 });
  for (const kind of ['quiz', 'game', 'simulation', 'pbl']) assert.ok(items.some((item) => item.type === kind || item.want === kind), `requested ${kind}`);
  assert.ok(items.some((item) => item.make?.page === 'recap' || /^What to remember/.test(item.title)), 'a requested summary is kept');
  assert.equal(items[0].title, 'What is an equation?', 'activity words do not leak into the title');
});
test('a project is a path of levels, and never asks for code', () => {
  for (const topic of ['other', ...PRACTICE_TOPICS] as const) for (const length of Object.keys(LENGTHS) as (keyof typeof LENGTHS)[]) for (const style of Object.keys(STYLES) as (keyof typeof STYLES)[]) {
    const plan = questPlan({ topic, title: 'Photosynthesis', seed: 4, material: topic === 'other' ? TEXT : '' }, { length, style });
    const name = `${topic} ${length} ${style}`;
    assert.equal(plan.files.length, 0, name);
    const tasks = plan.quest!.levels.flatMap((l) => l.tasks);
    assert.ok(length === 'quick' ? plan.quest!.levels.length <= 4 : plan.quest!.levels.length >= 5, `${name} has ${plan.quest!.levels.length}`);
    assert.equal(tasks.some((t) => t.kind === 'upload'), length !== 'quick', name);
    assert.equal(new Set(tasks.map((t) => t.id)).size, tasks.length, name);
    for (const t of tasks) {
      assert.ok(t.prompt && taskPoints(t) > 0, name);
      if (t.kind === 'choose') assert.equal(t.options.filter((o) => o.right).length, 1, `${name} ${t.prompt}`);
      if (t.kind === 'fill') assert.ok(t.words.includes(t.answer) && t.prompt.includes('___'), `${name} ${t.prompt}`);
      if (t.kind === 'sort') assert.equal(new Set(t.items.map((i) => i.bin)).size, 2, name);
    }
    assert.ok(!/\b(html|css|javascript|index\.|script)\b/i.test(JSON.stringify(plan.quest)), name);
  }
  assert.deepEqual([0, 1, 2, 5].map(starsFor), [3, 2, 2, 1]);
  assert.ok(styleFor('Photosynthesis', 'other', 1) in STYLES);
});
test('levels from a model are checked, and a longer project always shows its work', () => {
  const none = { options: [], pairs: [], items: [], bins: [], steps: [], looksFor: [], accept: 'photo' as const };
  const levels = [
    { title: 'Words', goal: 'g', tasks: [{ ...none, kind: 'choose' as const, prompt: 'Which?', options: [{ text: 'a', right: true }, { text: 'b', right: false }] }, { ...none, kind: 'choose' as const, prompt: 'Two right', options: [{ text: 'a', right: true }, { text: 'b', right: true }] }] },
    { title: 'Order', goal: 'g', tasks: [{ ...none, kind: 'order' as const, prompt: 'Put in order', items: ['1', '2', '3'] }] },
    { title: 'Do', goal: 'g', tasks: [{ ...none, kind: 'do' as const, prompt: 'Do it', steps: ['one'] }] },
    { title: 'Empty', goal: 'g', tasks: [{ ...none, kind: 'fill' as const, prompt: 'No gap here', answer: 'x', words: ['x', 'y', 'z'] }] },
  ];
  const quest = questFrom({ levels }, { length: 'medium' })!;
  assert.equal(quest.levels[0].tasks.length, 1, 'a question with two right answers is thrown away');
  assert.ok(quest.levels.at(-1)!.tasks[0].kind === 'upload');
  const long = Array.from({ length: 7 }, (_, i) => ({ title: `L${i}`, goal: 'g', tasks: [{ ...none, kind: i === 5 ? 'upload' as const : 'do' as const, prompt: 'Do it', steps: ['one'] }] }));
  assert.deepEqual(questFrom({ levels: long }, { length: 'quick' })!.levels.map((l) => l.title), ['L0', 'L1', 'L2', 'L6']);
  assert.equal(questFrom({ levels: levels.slice(3) }), undefined);
});
test('a model plan keeps its order while titles and notes are cleaned', () => {
  const raw = [
    { id: '1', title: 'Why Photosynthesis Matters', type: 'slide' as const, points: ['It gives us air.', 'This lesson is about 10 minutes: 6 to learn, 2 for a quiz'] },
    { id: '2', title: 'Quick Quiz: 5 Questions', type: 'quiz' as const, points: ['1. What gas do plants need?', 'Answers: carbon dioxide', 'The two gases'] },
    { id: '3', title: 'What to remember', type: 'slide' as const, points: ['a'] },
    { id: '4', title: 'Inside a leaf', type: 'slide' as const, points: ['b'] },
  ];
  const plan = arrange(raw, { topic: 'Photosynthesis', id: (k) => k, fill: true });
  assert.deepEqual(plan.map((p) => p.id), ['1', '2', '3', '4']);
  assert.equal(plan[0].title, 'Why Photosynthesis Matters');
  assert.equal(plan.at(-1)!.id, '4', 'the model chose the final page');
  assert.deepEqual(plan.find((p) => p.id === '2')!.points, ['The two gases'], 'the notes do not show the answers');
  assert.ok(!plan.some((p) => p.points.some((x) => /10 minutes/.test(x))));
  assert.ok(!plan.some((p) => /1HR|10 minutes/i.test(p.title)));
  assert.deepEqual(['Volcanoes', 'DNA', 'Kandy'].map(whatTitle), ['What are volcanoes?', 'What is DNA?', 'What is Kandy?']);
});
test('the voice says signs and units as words', () => {
  const says = { 'CO₂ and H₂O': 'C O 2 and H 2 O', 'It is 25 °C, or 40% more.': 'It is 25 degrees Celsius, or 40 percent more.', '3x + 5 = 26': '3 x plus 5 equals 26', '5 km and 1 kg, e.g. rice': '5 kilometres and 1 kilogram, for example, rice', '60 km/h': '60 kilometres per hour', 'Light → sugar': 'Light, then sugar', 'an area of 12 cm²': 'an area of 12 square centimetres', 'He is a student.': 'He is a student.', 'yes/no': 'yes or no', '$6CO_2 + 6H_2O \\rightarrow C_6H_{12}O_6$': '6 C O 2 plus 6 H 2 O, then C 6 H 12 O 6' };
  for (const [text, said] of Object.entries(says)) assert.equal(toSpeech(text), said);
});
test('a bracket does not cut a meaning in half', () => {
  const words = wordsIn('A volcano is a mountain that has lava (hot, liquid rock) coming out of a magma chamber under the ground.');
  assert.equal(words[0].meaning, 'A mountain that has lava coming out of a magma chamber under the ground');
});
test('the study chat tells working from questions, and reads the chosen lesson', () => {
  for (const work of ['Solve 3(x - 4) = 18\n3x - 4 = 18\n3x = 22', '2x + 5 = 11\n2x = 6\nx = 3']) assert.ok(isWorking(work), work);
  for (const ask of ['What is 2 + 2?', 'Why does this work?\nI do not understand it.', 'Hello', 'Tell me about 1815\nand the king\nof Kandy']) assert.ok(!isWorking(ask), ask);
  const ask = { mode: 'study' as const, topic: 'other' as const, title: 'Photosynthesis', points: [], turn: 0, locale: 'en' as const, material: TEXT };
  for (const text of ['Explain the main idea in simple words', 'What are the key words?']) {
    const said = localReply({ ...ask, text }).map((r) => r.text).join('\n');
    assert.ok(said.split('\n').length > 2 && !/==/.test(said), said);
    assert.ok(!wantsFact({ ...ask, text }), `${text} is about the lesson, not a word to look up`);
  }
});
test('A page that was only named is filled from the text, or not made at all', () => {
  const material = 'Leaves make sugar in the light. Many plants, such as cactus plants, open their stomata only at night. The roots of a plant take water out of the soil every day. The stem carries that water up to every leaf of the plant.';
  const ask = { topic: 'other' as const, pace: 'standard' as const, seed: 3, material };
  assert.match(builtInScene({ id: 'a', title: 'The roots', type: 'slide', points: [] }, ask).points.join(' '), /roots of a plant/);
  assert.match(builtInScene({ id: 'b', title: 'One more example', type: 'slide', points: [] }, ask).points.join(' '), /cactus/);
  assert.throws(() => builtInScene({ id: 'c', title: 'Volcanoes', type: 'slide', points: [] }, ask));
});
test('The words around a topic do not reach the search', () => {
  for (const s of ['Photosynthesis in 10 mins', 'Teach me, photosynthesis in 10 minutes', 'photosynthesis with a quiz and a game', 'Photosynthesis for beginners', 'What is photosynthesis?']) assert.equal(searchWords(cleanTitle(s)).toLowerCase(), 'photosynthesis', s);
  assert.equal(searchWords('The Hundred Years War'), 'Hundred Years War');
});
test('A wish for one more example gives a page with a good name', () => {
  assert.equal(planWish('Add one more example', [], 'Photosynthesis').add[0].title, 'One more example');
  assert.equal(planWish('add an example about cactus plants', [], 'Photosynthesis').add[0].title, 'Example: cactus plants');
});
test('An older lesson is shown in the new way, and its saved pages stay as they were', () => {
  const line = (i: number, text: string) => [{ id: `mark${i}`, type: 'shape', shape: 'circle', x: 60, y: 120 + i * 50, w: 10, h: 10 }, { id: `point${i}`, type: 'text', x: 80, y: 110 + i * 50, w: 800, h: 40, text, size: 24 }];
  const elements = [{ id: 'title', type: 'text', x: 60, y: 40, w: 880, h: 60, text: 'Why it matters', size: 40 }, ...line(0, 'This lesson is about 10 minutes: 6 minutes to learn.'), ...line(1, 'Plants make sugar.'), ...line(2, 'Plants give off oxygen.')];
  const old = { scenes: [{ id: 's', title: 'Why it matters', points: [], actions: [], content: { type: 'slide', background: 'paper', elements } }] } as never;
  const kept = JSON.stringify(old);
  const [scene] = (renewCourse(old) as { scenes: { content: { elements: { id: string; type: string; text?: string }[] } }[] }).scenes;
  assert.equal(JSON.stringify(old), kept);
  assert.ok(!scene.content.elements.some((e) => e.id.startsWith('mark') || /10 minutes/.test(e.text ?? '')));
  assert.match(scene.content.elements.find((e) => e.id === 'point1')!.text!, /sugar/);
  assert.ok(scene.content.elements.some((e) => e.id === 'point2'));
});

