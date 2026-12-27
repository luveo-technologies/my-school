/** Turns topic notes and practice questions into class pages. Used offline and when no AI key is set. */
import type { Action, Course, Locale, OutlineItem, Pace, QuizQuestion, Role, Scene, SlideElement, Tone, TopicId } from '@/types';
import { TOPIC_NAMES } from '@/lib/config';
import { choicesFor, makeProblem, shuffled, seeded, type PracticeTopic } from '@/lib/math/generators';
import { arrow, fromPoints, groundFor, layOut } from './deck';
import { mapPicture, mathsPicture, type Picture } from './drawings';
import { formulaById } from './formulas';
import { TOPICS } from './topics';

const sceneId = (key: string) => `s-${key}`;
type NoId<A> = A extends unknown ? Omit<A, 'id'> : never;
type Draft = { title: string; points: string[]; topic: TopicId; content: Scene['content']; actions: NoId<Action>[] };
const finish = (key: string, d: Draft): Scene => ({
  id: sceneId(key),
  status: 'ready',
  title: d.title,
  points: d.points,
  topic: d.topic,
  content: d.content,
  actions: d.actions.map((a, i) => ({ ...a, id: `${key}-a${i}` }) as Action),
});
const speak = (role: string, text: string, si?: string) => ({ type: 'SPEAK' as const, role, text, ...(si ? { si } : {}) });
const spot = (elementId: string) => ({ type: 'SPOTLIGHT' as const, elementId });

const T = (id: string, x: number, y: number, w: number, h: number, text: string, size: number, more: Partial<Extract<SlideElement, { type: 'text' }>> = {}): SlideElement => ({ id, type: 'text', x, y, w, h, text, size, ...more });
const F = (id: string, x: number, y: number, w: number, h: number, tex: string, size: number, more: Partial<Extract<SlideElement, { type: 'formula' }>> = {}): SlideElement => ({ id, type: 'formula', x, y, w, h, tex, size, ...more });
const Frame = (id: string, x: number, y: number, w: number, h: number, tone: Tone, more: Partial<Extract<SlideElement, { type: 'card' }>> = {}): SlideElement => ({ id, type: 'card', x, y, w, h, tone, look: 'soft', ...more });
/** Long formulas get a smaller size so they stay inside their box. */
const fit = (tex: string, w: number, max: number) => {
  const glyphs = tex.replace(/\\text\{([^}]*)\}/g, '$1').replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a: string, b: string) => (a.length > b.length ? a : b)).replace(/\\begin\{aligned\}(.*?)\\\\.*?\\end\{aligned\}/s, '$1').replace(/\\[a-zA-Z]+|[{}\\&]/g, ' ').replace(/\s+/g, ' ').length;
  return Math.max(18, Math.min(max, Math.floor(w / Math.max(4, glyphs * 0.62))));
};
/** Lessons say first what the thing is. The question of the topic comes later, from a classmate. */
export const WHAT: Record<PracticeTopic, string> = {
  'algebraic-fractions': 'What is an algebraic fraction?', 'linear-equations': 'What is an equation?', 'simultaneous-equations': 'What are simultaneous equations?', inequalities: 'What is an inequality?',
  formulae: 'What is a formula?', graphs: 'What is a straight-line graph?', statistics: 'What is an average?', 'word-problems': 'What is a word problem?',
};

export function ideaPage(topic: PracticeTopic, key: string): Scene {
  const t = TOPICS[topic];
  const f = formulaById(t.formulaIds[0])!;
  return finish(key, {
    title: WHAT[topic],
    topic,
    points: [t.idea.en, f.name],
    content: layOut({
      title: WHAT[topic], lead: t.idea.en, layout: 'hero', ground: 'cover',
      parts: [{ kind: 'card', id: 'real', title: 'In real life', text: t.real.en, icon: 'home', tone: 'emerald' }, { kind: 'card', id: 'hook', title: 'The big question', text: t.hook, icon: 'question', tone: 'coral' }, { kind: 'formula', id: 'formula', tex: f.tex, label: f.name, formulaId: f.id, size: fit(f.tex, 288, 40) }],
    }),
    actions: [
      spot('lead'),
      speak('teacher', t.idea.en, t.idea.si),
      spot('real'),
      speak('teacher', t.real.en, t.real.si),
      spot('hook'),
      speak('curious', `Miss, I have a question. ${t.hook}`),
      spot('formula'),
      speak('teacher', `That is the question for today, and this rule is the answer: ${f.name.toLowerCase()}. Do not learn it by heart yet. First we will see why it works.`, 'අද ප්‍රශ්නය ඒකයි, උත්තරය මේ රීතියයි. තාම කටපාඩම් කරන්න එපා. මුලින්ම මේක හරියන්නේ ඇයි කියලා බලමු.'),
    ],
  });
}

export function whyPage(topic: PracticeTopic, key: string): Scene {
  const t = TOPICS[topic];
  const f = formulaById(t.formulaIds[0])!;
  return finish(key, {
    title: 'How it works',
    topic,
    points: [t.why.en],
    content: layOut({
      title: 'How it works', layout: 'split', ground: 'dots',
      parts: [{ kind: 'picture', id: 'picture', ...mathsPicture(topic) }, { kind: 'card', id: 'why', title: 'The idea', text: t.why.en, icon: 'bulb', tone: 'primary' }, { kind: 'card', id: 'when', title: 'Use it when', text: f.when, icon: 'target', tone: 'emerald' }],
    }),
    actions: [
      spot('why'),
      speak('teacher', t.why.en, t.why.si),
      speak('curious', 'Miss, I can use the rule, but I do not see why it is true.', 'මිස්, රීතිය පාවිච්චි කරන්න පුළුවන්, නමුත් ඒක හරි ඇයි කියලා පේන්නේ නැහැ.'),
      speak('teacher', 'Good question. Watch the whiteboard.', 'හොඳ ප්‍රශ්නයක්. සුදු පුවරුව බලන්න.'),
      ...t.board.flatMap((b, i) => [{ type: 'WHITEBOARD_DRAW' as const, clear: i === 0, shapes: b.shapes }, speak('teacher', b.say.en, b.say.si)]),
      spot('picture'),
      speak('notes', 'Miss, when do I use this in the exam?', 'මිස්, විභාගයේදී මේක පාවිච්චි කරන්නේ කොයි වෙලාවටද?'),
      spot('when'),
      speak('teacher', `Use it when ${f.when[0].toLowerCase()}${f.when.slice(1)}`),
    ],
  });
}

export function workedPage(topic: PracticeTopic, key: string, seed: number, kind?: number): Scene {
  const p = makeProblem(topic, seed, kind);
  const steps = p.steps;
  const long = p.text.length > 95;
  const top = long ? 206 : 182;
  const gap = Math.min(92, (536 - top) / steps.length);
  return finish(key, {
    title: 'Worked example',
    topic,
    points: [p.text, ...steps.map((s) => s.text)],
    content: {
      type: 'slide',
      background: 'sand',
      elements: [
        T('title', 56, 26, 888, 48, 'Worked example', 32, { weight: 700, tone: 'primary' }),
        Frame('question', 56, 80, 888, top - 96, 'primary', { text: p.text, icon: 'question', look: 'line', row: true }),
        ...steps.flatMap((s, i): SlideElement[] => {
          const y = top + i * gap;
          return [
            Frame(`step${i}`, 68, y, s.tex ? 470 : 876, gap - 14, i === steps.length - 1 ? 'emerald' : 'sky', { text: s.text, badge: String(i + 1), row: true }),
            ...(s.tex ? [F(`tex${i}`, 560, y, 384, gap - 14, s.tex, fit(s.tex, 370, 30))] : []),
          ];
        }),
      ],
    },
    actions: [
      spot('question'),
      speak('teacher', 'Read the question first. What do we know, and what do we want?', 'මුලින්ම ප්‍රශ්නය කියවන්න. අපි දන්නේ මොනවාද? හොයන්න ඕන මොකක්ද?'),
      ...steps.flatMap((s, i) => [spot(`step${i}`), speak('teacher', s.text), ...(i === 0 && steps.length > 2 ? [speak('curious', 'Miss, how do you know what to do first?', 'මිස්, මුලින්ම කරන්න ඕන දේ දන්නේ කොහොමද?'), speak('teacher', 'I look at what I want to find, and I ask what is in the way. That goes first.', 'හොයන්න ඕන දේ බලලා, ඒකට බාධා කරන්නේ මොකක්ද කියලා අහනවා. මුලින්ම ඒක අයින් කරනවා.')] : [])]),
      { ...spot(`tex${steps.length - 1}`), how: 'circle' as const },
      speak('thinker', 'Can we check it without the answer book?', 'පිළිතුරු පොත නැතුව හරිද කියලා බලන්න පුළුවන්ද?'),
      speak('teacher', 'Yes. Put your answer back into the question and see if it still fits. Then read the steps once more in Sinhala if the English is hard.', p.explanationSi),
    ],
  });
}

export function trapPage(topic: PracticeTopic, key: string): Scene {
  const { trap } = TOPICS[topic];
  return finish(key, {
    title: 'A mistake to watch for',
    topic,
    points: [trap.rule.en],
    content: {
      type: 'slide',
      background: 'night',
      elements: [
        T('title', 56, 34, 888, 60, 'A mistake to watch for', 40, { weight: 700 }),
        Frame('badbox', 56, 118, 412, 236, 'red'),
        { id: 'badmark', type: 'icon', name: 'cross', x: 78, y: 136, w: 46, h: 46, tone: 'red', plate: 'solid' },
        T('badhead', 138, 142, 310, 36, 'Not this', 24, { weight: 700, tone: 'red' }),
        F('bad', 72, 196, 380, 140, trap.wrong, fit(trap.wrong, 366, 32)),
        arrow('fix', { x: 476, y: 236 }, { x: 526, y: 236 }, 'ink'),
        Frame('goodbox', 532, 118, 412, 236, 'emerald'),
        { id: 'goodmark', type: 'icon', name: 'check', x: 554, y: 136, w: 46, h: 46, tone: 'emerald', plate: 'solid' },
        T('goodhead', 614, 142, 310, 36, 'This', 24, { weight: 700, tone: 'emerald' }),
        F('good', 548, 196, 380, 140, trap.right, fit(trap.right, 366, 32)),
        Frame('rule', 56, 392, 888, 118, 'amber', { text: trap.rule.en, icon: 'warning', row: true, look: 'line' }),
      ],
    },
    actions: [
      spot('bad'),
      speak('joker', trap.student.en, trap.student.si),
      speak('teacher', trap.test.en, trap.test.si),
      speak('joker', 'Oh. So what should I do instead?', 'ඕහ්. එහෙනම් මම කරන්න ඕන මොකක්ද?'),
      { ...spot('good'), how: 'circle' as const },
      speak('teacher', trap.rule.en, trap.rule.si),
      spot('rule'),
    ],
  });
}

export function playPage(topic: PracticeTopic, key: string): Scene {
  const { play } = TOPICS[topic];
  return finish(key, {
    title: 'Your turn to try',
    topic,
    points: [play.challenge, play.tip],
    content: { type: 'interactive', kind: play.kind, challenge: play.challenge, tip: play.tip },
    actions: [
      speak('teacher', `Now you try. ${play.challenge}`, 'දැන් ඔයා කරලා බලන්න. උඩ තියෙන අභියෝගය කියවන්න.'),
      ...play.moves.flatMap((m) => [{ type: 'INTERACTIVE_UPDATE' as const, state: m.state }, speak('teacher', m.say.en, m.say.si)]),
    ],
  });
}

export function questionsFor(topics: PracticeTopic[], seed: number, count: number, pace: Pace): QuizQuestion[] {
  const r = seeded(seed + 5);
  return Array.from({ length: count }, (_, i): QuizQuestion => {
    const topic = topics[i % topics.length];
    const id = `q${seed}-${i}`;
    const kinds: QuizQuestion['kind'][] = pace === 'challenge' ? ['single', 'short', 'multiple', 'short'] : ['single', 'multiple', 'short', 'single'];
    const kind = kinds[i % kinds.length];
    if (kind === 'multiple' && i < topics.length * 4) {
      const m = TOPICS[topic].multi;
      const options = shuffled(r, [...m.right.map((tex) => ({ tex, ok: true, why: 'Right.' })), ...m.wrong.map((w) => ({ ...w, ok: false }))]).map((o, k) => ({ id: 'abcd'[k], text: `$${o.tex}$`, why: o.why, ok: o.ok }));
      return {
        id, kind, topic, prompt: m.prompt, points: 2,
        options: options.map(({ id: key, text, why }) => ({ id: key, text, why })),
        correct: options.filter((o) => o.ok).map((o) => o.id),
        explanation: m.explain,
        hints: ['Test each choice on its own.', `Use the main idea: ${TOPICS[topic].trap.rule.en}`, 'Put a small number in for the letter and compare.', m.explain],
      };
    }
    const p = makeProblem(topic, seed + i * 13);
    const base = { id, topic, prompt: p.text, statement: p.statement, answer: p.answer, answerMode: p.mode, explanation: p.steps.map((s) => (s.tex ? `${s.text} $${s.tex}$` : s.text)).join('\n'), explanationSi: p.explanationSi, hints: p.hints };
    if (kind === 'short') return { ...base, kind, points: 2 };
    const options = choicesFor(p, seed + i);
    return {
      ...base, kind: 'single', points: 1,
      options: options.map((o, k) => ({ id: 'abcd'[k], text: `$${o.text}$`, why: o.why })),
      correct: ['abcd'[options.findIndex((o) => o.correct)]],
    };
  });
}

export function quizPage(topics: PracticeTopic[], key: string, seed: number, count: number, pace: Pace, title = 'Quick check'): Scene {
  return finish(key, {
    title,
    topic: topics.length === 1 ? topics[0] : 'other',
    points: [`${count} questions`, topics.map((t) => TOPIC_NAMES[t].en).join(', ')],
    content: { type: 'quiz', questions: questionsFor(topics, seed, count, pace) },
    actions: [speak('teacher', 'Try these. If you get stuck, ask for a hint. Hints are not cheating.', 'මේවා කරලා බලන්න. හිර වුණොත් ඉඟියක් ගන්න. ඒක වංචාවක් නෙවෙයි.')],
  });
}

const RECAP_SAVE = ['Save the formulas you want to keep. They will be in your Formula Pocket, even without internet.', 'ඔයාට ඕන සූත්‍ර සුරකින්න. අන්තර්ජාලය නැතුවත් Formula Pocket එකේ තියෙනවා.'] as const;
export function recapPage(topics: PracticeTopic[], key: string): Scene {
  if (topics.length === 1) {
    const topic = topics[0];
    const rule = TOPICS[topic].trap.rule;
    const cards = TOPICS[topic].formulaIds.slice(0, 3).map((id) => formulaById(id)!);
    const w = (888 - 24 * (cards.length - 1)) / cards.length;
    return finish(key, {
      title: 'What to remember',
      topic,
      points: [rule.en, ...cards.map((f) => f.name)],
      content: {
        type: 'slide',
        background: 'mint',
        elements: [
          T('title', 56, 34, 888, 60, 'What to remember', 40, { weight: 700 }),
          Frame('rule', 56, 108, 888, 104, 'primary', { text: rule.en, icon: 'bulb', row: true, look: 'solid' }),
          ...cards.flatMap((f, i) => {
            const x = 56 + i * (w + 24);
            return [
              Frame(`card${i}`, x, 246, w, 240, (['primary', 'coral', 'violet'] as const)[i], { look: 'line' }),
              F(`formula${i}`, x + 16, 262, w - 32, 146, f.tex, fit(f.tex, w - 48, 40), { label: f.name, formulaId: f.id }),
              T(`name${i}`, x + 16, 424, w - 32, 34, f.name, 21, { align: 'center', tone: 'primary', weight: 700 }),
            ];
          }),
        ],
      },
      actions: [
        spot('rule'),
        speak('teacher', rule.en, rule.si),
        spot('formula0'),
        speak('teacher', RECAP_SAVE[0], RECAP_SAVE[1]),
      ],
    });
  }
  const rows = topics.map((t) => [TOPIC_NAMES[t].en, TOPICS[t].trap.rule.en]);
  return finish(key, {
    title: 'What to remember',
    topic: topics.length === 1 ? topics[0] : 'other',
    points: rows.map((r) => r.join(': ')),
    content: layOut({ title: 'What to remember', ground: 'mint', parts: topics.slice(0, 6).map((t, i) => ({ kind: 'card', id: `t${i}`, title: TOPIC_NAMES[t].en, text: TOPICS[t].trap.rule.en, icon: 'bulb' })) }),
    actions: [
      ...topics.flatMap((t, i) => [...(i < 6 ? [spot(`t${i}`)] : []), speak('teacher', TOPICS[t].trap.rule.en, TOPICS[t].trap.rule.si)]),
      speak('teacher', RECAP_SAVE[0], RECAP_SAVE[1]),
    ],
  });
}

/* ---------- Outlines without AI ---------- */
export type PlanItem = OutlineItem & { make?: { page: 'idea' | 'why' | 'worked' | 'trap' | 'play' | 'quiz' | 'recap'; topic: PracticeTopic; n?: number }; extra?: PageExtra; ready?: Pick<Scene, 'content' | 'actions'> };
/** What a lesson made from a text already knows about a page. */
export interface PageExtra { picture?: Picture; /** The parts of the lesson, for a page with a map of it. */ map?: { title: string; parts: { name: string; words: string[] }[] }; words?: { word: string; meaning: string }[]; questions?: QuizQuestion[]; credit?: string; /** Questions of classmates about this page, with the answer of the teacher. */ asks?: { role: string; text: string; answer: string }[]; /** Which page of the lesson it is, for its colours. */ page?: number }

export function planLesson(topic: PracticeTopic, pace: Pace, _interactive?: boolean): PlanItem[] {
  const t = TOPICS[topic];
  const item = (page: NonNullable<PlanItem['make']>['page'], type: OutlineItem['type'], title: string, points: string[], n?: number): PlanItem => ({ id: `${topic}-${page}${n ?? ''}`, type, title, points, make: { page, topic, n } });
  // These are explanatory pages, not a mandatory agenda. Practice, a quiz and
  // other activities are added by the outline only when the request needs them.
  const items: PlanItem[] = [item('idea', 'slide', WHAT[topic], [t.idea.en]), item('why', 'slide', 'How it works', [t.why.en])];
  if (pace !== 'challenge') items.push(item('worked', 'slide', 'Worked example', ['One question solved step by step'], 0));
  items.push(item('trap', 'slide', 'A mistake to watch for', [t.trap.rule.en]));
  if (pace === 'guided') items.push(item('worked', 'slide', 'A second worked example', ['A slightly harder one'], 1));
  // Keep a recap available for a request that explicitly asks for a summary;
  // withDoing removes it otherwise rather than forcing it onto every lesson.
  items.push(item('recap', 'slide', 'What to remember', [t.trap.rule.en]));
  return items;
}

export function buildPlanned(item: PlanItem, pace: Pace, seed: number): Scene {
  const { page, topic, n = 0 } = item.make!;
  const key = `${item.id}-${seed}`;
  const scene =
    page === 'idea' ? ideaPage(topic, key)
    : page === 'why' ? whyPage(topic, key)
    : page === 'worked' ? workedPage(topic, key, seed + n, n)
    : page === 'trap' ? trapPage(topic, key)
    : page === 'play' ? playPage(topic, key)
    : page === 'quiz' ? quizPage([topic], key, seed, pace === 'challenge' ? 5 : 4, pace)
    : recapPage([topic], key);
  const title = scene.content?.type === 'slide' ? { ...scene, content: { ...scene.content, elements: scene.content.elements.map((e) => (e.id === 'title' && e.type === 'text' ? { ...e, text: item.title } : e)) } } : scene;
  return { ...title, id: item.id, title: item.title, points: item.points };
}

/** A page made from text: used for subjects the built-in lessons do not cover. */
export function textPage(item: OutlineItem, topic: TopicId, note?: string, extra: PageExtra = {}): Scene {
  const page = extra.page ?? 1;
  const asks = (extra.asks ?? []).flatMap((a) => [speak(a.role, a.text), speak('teacher', a.answer)]);
  if (extra.words?.length) {
    const words = extra.words.slice(0, 6);
    return finish(item.id, {
      title: item.title, topic, points: item.points,
      content: layOut({ title: item.title, layout: 'cards', ground: groundFor(page), parts: words.map((w, i) => ({ kind: 'card', id: `word${i}`, title: w.word, text: w.meaning })) }),
      actions: words.flatMap((w, i) => [spot(`word${i}`), ...(i === 1 ? [speak('curious', `Miss, what does “${w.word}” mean?`)] : []), speak('teacher', `${w.word}: ${w.meaning}`)]),
    });
  }
  if (extra.map)
    return finish(item.id, {
      title: item.title, topic, points: item.points,
      content: layOut({ title: item.title, ground: 'paper', parts: [{ kind: 'picture', id: 'picture', ...mapPicture(extra.map.title, extra.map.parts) }] }),
      actions: [spot('picture'), speak('teacher', 'Here is the whole lesson in one picture. The topic is in the middle and its parts are around it.'), speak('notes', 'Miss, how can I remember all of this?'), speak('teacher', `Start in the middle and go round: ${extra.map.parts.map((p) => p.name).join(', ')}. Tonight, draw it once from memory.`)],
    });
  const points = item.points.length ? item.points.slice(0, 6) : ['Write what you already know about this.'];
  const content = fromPoints({ title: item.title, points, page, first: page === 0, ...(extra.picture ? { picture: { src: extra.picture.src, alt: extra.picture.alt } } : {}), ...(extra.credit ? { credit: extra.credit } : {}) });
  const half = Math.ceil(points.length / 2) - 1;
  return finish(item.id, {
    title: item.title, topic, points, content,
    actions: [
      ...points.flatMap((p, i) => [...(content.elements.some((e) => e.id === `point${i}`) ? [spot(`point${i}`)] : []), speak('teacher', p), ...(i === half ? asks : [])]),
      ...(note ? [speak('teacher', note)] : []),
    ],
  });
}

export function makeCourse(input: { id: string; title: string; prompt: string; topic: TopicId; locale: Locale; pace: Pace; roles: Role[]; scenes: Scene[]; source: Course['source']; engine: Course['engine']; at: number }): Course {
  const { at, ...rest } = input;
  return { ...rest, folderId: null, createdAt: at, updatedAt: at };
}
