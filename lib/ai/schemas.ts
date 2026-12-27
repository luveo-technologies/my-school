import { z } from 'zod';
import { GROUNDS, LAYOUTS, TONES } from '@/lib/content/deck';
import { MAX_QUESTION_PAUSE_MS } from '@/lib/content/pauses';

export const localeSchema = z.enum(['mixed', 'en', 'si', 'ta', 'ar']);
export const paceSchema = z.enum(['guided', 'standard', 'challenge']);
export const tierSchema = z.enum(['T0', 'T1', 'T2']);
export const topicSchema = z.enum(['algebraic-fractions', 'linear-equations', 'simultaneous-equations', 'inequalities', 'formulae', 'graphs', 'statistics', 'word-problems', 'other']);
export const errorSchema = z.enum(['concept', 'formula', 'calculation', 'careless', 'misread', 'method', 'other']);
export const imageSchema = z.object({ mime: z.string().regex(/^image\/(png|jpeg|webp)$/), data: z.string().max(8_000_000) });
export const weakSchema = z.record(z.string(), z.number()).default({});

const chip = z.object({ text: z.string(), role: z.enum(['given', 'asked', 'context']).catch('context'), maths: z.string().optional() });
export const doctorAnswer = z.object({
  question: z.string(),
  steps: z.array(z.object({ n: z.number(), studentText: z.string(), isCorrect: z.boolean(), note: z.string().default('') })).min(1),
  firstErrorStep: z.number().nullable(),
  errorType: errorSchema.catch('other'),
  explanation: z.string(),
  explanationSi: z.string().optional(),
  fix: z.string(),
  topic: topicSchema.catch('other'),
  similarQuestion: z.object({ text: z.string(), answer: z.string(), steps: z.array(z.string()) }),
});
export const startKitAnswer = z.object({
  restatePrompt: z.string(),
  chips: z.array(chip).min(1),
  topic: z.string(),
  methods: z.array(z.object({ text: z.string(), correct: z.boolean(), why: z.string() })).length(3).refine((m) => m.filter((x) => x.correct).length === 1, 'exactly one method must be correct'),
  firstStepHint: z.string(),
  hints: z.array(z.string()).length(4),
});
export const translationAnswer = z.object({
  chips: z.array(chip).min(1),
  variables: z.array(z.object({ symbol: z.string().max(3), meaning: z.string() })),
  equations: z.array(z.string()),
  steps: z.array(z.string()),
  answer: z.string().default(''),
});
const KIND = { slide: { type: 'slide' }, quiz: { type: 'quiz' }, simulation: { type: 'interactive', want: 'simulation' }, interactive: { type: 'interactive', want: 'simulation' }, game: { type: 'interactive', want: 'game' }, code: { type: 'code' }, project: { type: 'pbl' }, pbl: { type: 'pbl' } } as const;
/** Models write a number, a list or nothing where a text belongs. A long text is cut, so one long line never costs the whole page. */
const words = (max: number) => z.preprocess((v) => (typeof v === 'number' ? String(v) : Array.isArray(v) ? v.join(' ') : typeof v === 'string' ? v.trim().slice(0, max) : v === null ? undefined : v), z.string());
const maybe = (max: number) => words(max).optional().catch(undefined);
/** Keeps the good ones of a list. One wrong item is left out, and the rest still counts. */
const list = <T extends z.ZodType>(item: T, max: number) => z.preprocess((v) => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]), z.array(z.unknown())).transform((all) => all.flatMap((v) => { const r = item.safeParse(v); return r.success ? [r.data as z.output<T>] : []; }).slice(0, max));
const kindWord = z.preprocess((v) => (typeof v === 'string' ? ({ lesson: 'slide', page: 'slide', summary: 'slide', recap: 'slide', check: 'quiz', test: 'quiz', activity: 'simulation' } as Record<string, string>)[v.toLowerCase()] ?? v.toLowerCase() : v), z.enum(Object.keys(KIND) as [keyof typeof KIND]).catch('slide'));
export const outlineLine = z.object({ title: words(140).pipe(z.string().min(2)), type: kindWord, points: list(words(300), 8) }).transform(({ type, ...rest }) => ({ ...rest, ...KIND[type] }));
/** What the small chat next to the plan may change. Pages are counted from 1. */
export const planAnswer = z.object({
  say: words(400),
  add: list(z.object({ after: z.coerce.number().int().min(0).max(60).optional().catch(undefined), title: words(140), type: kindWord, points: list(words(300), 8) }).transform(({ type, ...rest }) => ({ ...rest, ...KIND[type] })), 6),
  change: list(z.object({ page: z.coerce.number().int().min(1).max(60), title: maybe(140), points: list(words(300), 8), type: kindWord.optional() }).transform(({ type, ...rest }) => ({ ...rest, ...(type ? KIND[type] : {}) })), 12),
  remove: list(z.coerce.number().int().min(1).max(60), 12),
  move: list(z.object({ page: z.coerce.number().int().min(1).max(60), to: z.coerce.number().int().min(1).max(60) }), 12),
});

const hint = z.string();
const drawing = { svg: z.string().min(60).max(24_000).refine((s) => /<svg[\s\S]*<\/svg>/i.test(s), 'must be one complete <svg>...</svg>'), alt: z.string().min(3).max(300) };
export const drawAnswer = z.object(drawing);
const tone = z.preprocess((v) => ({ blue: 'primary', green: 'emerald', orange: 'coral', yellow: 'amber', purple: 'violet', pink: 'coral', black: 'ink', grey: 'muted', gray: 'muted' })[String(v)] ?? v, z.enum(TONES as [string, ...string[]])).optional().catch(undefined).transform((v) => v as (typeof TONES)[number] | undefined);
const place = z.coerce.number().min(-20).max(1020);
const box = { x: place.optional().catch(undefined), y: place.optional().catch(undefined), w: place.optional().catch(undefined), h: place.optional().catch(undefined) };
const spoken = { say: maybe(900), saySi: maybe(1400), how: z.enum(['lift', 'marker', 'circle', 'underline', 'arrow']).optional().catch(undefined), ...box };
const part = z.preprocess((v) => { const o = v as Record<string, unknown>; return o && typeof o === 'object' ? { ...o, kind: ({ text: 'card', point: 'card', image: 'picture', equation: 'formula', tip: 'note' } as Record<string, string>)[String(o.kind)] ?? o.kind } : v; }, z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('card'), title: maybe(70), text: maybe(260), icon: maybe(40), big: maybe(24), badge: maybe(6), tone, look: z.enum(['soft', 'solid', 'line', 'plain']).optional().catch(undefined), ...spoken }).refine((c) => c.title || c.text || c.big),
  z.object({ kind: z.literal('formula'), tex: words(400).pipe(z.string().min(1)), label: maybe(80), ...spoken }),
  z.object({ kind: z.literal('table'), rows: z.array(z.array(words(160))).min(2).transform((r) => r.slice(0, 8).map((c) => c.slice(0, 5))), ...spoken }),
  z.object({ kind: z.literal('chart'), chart: z.enum(['bar', 'line']).catch('bar'), data: list(z.object({ name: words(30), value: z.coerce.number() }), 10).pipe(z.array(z.object({ name: z.string(), value: z.number() })).min(2)), xLabel: maybe(40), yLabel: maybe(40), ...spoken }),
  z.object({ kind: z.literal('picture'), ...drawing, ...spoken }),
  z.object({ kind: z.literal('diagram'), source: words(1500).pipe(z.string().min(8)), ...spoken }),
  z.object({ kind: z.literal('note'), text: words(160).pipe(z.string().min(3)), icon: maybe(40), tone, ...spoken }),
]));
const extra = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), text: words(200), size: z.coerce.number().min(14).max(110).catch(24), tone, x: place, y: place, w: place, h: place }),
  z.object({ type: z.literal('icon'), name: words(40), tone, plate: z.enum(['none', 'soft', 'solid']).optional().catch(undefined), x: place, y: place, w: place, h: place }),
  z.object({ type: z.literal('shape'), shape: z.enum(['rect', 'ellipse', 'pill', 'ring', 'triangle', 'diamond', 'hexagon', 'star', 'blob']), tone, filled: z.boolean().catch(true), x: place, y: place, w: place, h: place }),
  z.object({ type: z.literal('arrow'), from: z.tuple([place, place]), to: z.tuple([place, place]), bend: z.coerce.number().min(-1).max(1).catch(0), dash: z.boolean().optional().catch(undefined), tone }),
]);
const pen = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), x: place, y: place, text: words(90), size: z.coerce.number().min(16).max(80).catch(32), tone }),
  z.object({ kind: z.literal('formula'), x: place, y: place, tex: words(200), size: z.coerce.number().min(18).max(80).catch(38), tone }),
  z.object({ kind: z.literal('box'), x: place, y: place, w: place, h: place, tone, filled: z.boolean().optional().catch(undefined) }),
  z.object({ kind: z.literal('circle'), x: place, y: place, r: z.coerce.number().min(3).max(260), tone, filled: z.boolean().optional().catch(undefined) }),
  z.object({ kind: z.literal('arrow'), from: z.tuple([place, place]), to: z.tuple([place, place]), bend: z.coerce.number().min(-200).max(200).catch(0), tone }),
  z.object({ kind: z.literal('path'), d: words(1200).pipe(z.string().regex(/^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]+$/)), tone }),
  z.object({ kind: z.enum(['tick', 'cross', 'ring', 'under', 'star']), x: place, y: place, w: place, h: place, tone }),
]);
export const slideAnswer = z.object({
  title: maybe(120), lead: maybe(170), open: maybe(700), openSi: maybe(1200),
  layout: z.enum([...LAYOUTS, 'free']).optional().catch(undefined),
  ground: z.enum(GROUNDS as [string, ...string[]]).optional().catch(undefined).transform((v) => v as (typeof GROUNDS)[number] | undefined),
  parts: list(part, 8), extras: list(extra, 16),
  board: list(z.object({ after: z.coerce.number().int().min(0).max(12).optional().catch(undefined), write: list(words(90), 5), flow: list(words(48), 8), loop: z.boolean().optional().catch(undefined), draw: list(pen, 24), say: words(700), saySi: maybe(1200) }).refine((b) => b.write.length || b.flow.length || b.draw.length), 5),
  asks: list(z.object({ after: z.coerce.number().int().min(0).max(12).catch(1), who: words(20), text: words(320), answer: words(700), answerSi: maybe(1200), pause: z.coerce.number().int().min(0).max(MAX_QUESTION_PAUSE_MS).optional().catch(undefined) }), 3),
}).refine((a) => a.parts.length > 0, 'parts: write at least 2 parts, each with a "kind"');
export const quizAnswer = z.object({
  questions: list(z.object({
    kind: z.enum(['single', 'multiple', 'short']).catch('single'),
    prompt: words(700).pipe(z.string().min(5)),
    options: list(z.object({ text: words(300).pipe(z.string().min(1)), right: z.preprocess((v) => v === 'true' || v === true, z.boolean()), why: words(400).catch('') }), 6),
    answer: words(120).catch(''),
    explanation: words(1200).catch(''),
    explanationSi: maybe(2000),
    hints: list(words(700), 4).transform((h) => [0, 1, 2, 3].map((i) => h[i] ?? h.at(-1) ?? 'Read the question once more, slowly.') as [string, string, string, string]),
  }).refine((q) => q.answer || q.options.some((o) => o.right)), 8).refine((q) => q.length > 0, 'write 4 questions, each with a right answer'),
});
const named = { title: z.string().max(120).default(''), say: z.string().min(1) };
const three = z.tuple([hint, hint, hint]);
const test = z.object({ label: z.string().min(3).max(160), test: z.string().min(3).max(600) });
export const interactiveAnswer = z.object({ ...named, html: z.string().min(60).max(40_000), challenge: z.string().min(3), tip: z.string() });
export const codeAnswer = z.object({ ...named, goal: z.string().min(5).max(500), page: z.string().max(4000).default('<div id="out"></div>'), starter: z.string().min(20).max(6000), solution: z.string().min(20).max(6000), checks: z.array(test).min(2).max(5), hints: three });
const task = z.object({
  kind: z.enum(['choose', 'match', 'order', 'sort', 'fill', 'do', 'write', 'upload']),
  prompt: words(500).pipe(z.string().min(4)), why: maybe(400),
  options: list(z.object({ text: words(200).pipe(z.string().min(1)), right: z.preprocess((v) => v === 'true' || v === true, z.boolean()), why: maybe(300) }), 5),
  pairs: list(z.object({ a: words(80).pipe(z.string().min(1)), b: words(120).pipe(z.string().min(1)) }), 6),
  items: list(z.union([words(160), z.object({ text: words(120), bin: z.coerce.number().int().min(0).max(1) })]), 8),
  bins: list(words(60), 2), answer: maybe(60), words: z.union([z.array(words(60)), z.coerce.number()]).optional().catch(undefined),
  steps: list(words(260), 7), looksFor: list(words(200), 5), accept: z.enum(['photo', 'file']).catch('photo'),
});
/** One daily level. */
export const levelAnswer = z.object({ title: words(80).catch(''), goal: words(200).catch(''), tasks: list(task, 9).refine((l) => l.length > 2, 'write 6 tasks, each with every part its kind needs') });
export const projectAnswer = z.object({ title: words(120).pipe(z.string().min(3)), say: maybe(600), brief: words(600).pipe(z.string().min(10)), minutes: z.coerce.number().min(5).max(600).catch(40), length: z.enum(['quick', 'medium', 'long']).optional().catch(undefined), style: z.enum(['challenge', 'experiment', 'model', 'survey', 'story', 'design', 'teach']).optional().catch(undefined), levels: list(z.object({ title: words(80), goal: words(200).catch(''), icon: maybe(12), tasks: list(task, 7) }), 9).refine((l) => l.length > 1, 'levels: write at least 3 levels, each with tasks') });
export type ProjectAnswer = z.output<typeof projectAnswer>;
export const workAnswer = z.object({ ok: z.boolean(), good: list(words(300), 5), fix: list(words(300), 5), say: words(500).catch('') });
const flag = z.preprocess((v) => v === 'true' || v === true, z.boolean());
const point = z.object({ text: words(500).pipe(z.string().min(1)), marks: z.coerce.number().min(0.5).max(150).catch(1) });
/** Questions for one part of a paper. What does not fit is left out, and the app asks again for the rest. */
export const paperAnswer = z.object({
  questions: list(z.object({
    topic: words(120).catch(''), skill: z.enum(['know', 'understand', 'apply', 'think']).catch('know'), weak: flag.catch(false),
    prompt: words(2400).catch(''),
    options: list(words(300).pipe(z.string().min(1)), 6), right: z.coerce.number().int().min(1).max(6).optional().catch(undefined), why: words(900).catch(''),
    parts: list(z.object({ label: words(8).catch(''), ask: words(1200).pipe(z.string().min(3)), marks: z.coerce.number().min(1).max(150).catch(1), answer: words(1800).catch(''), points: list(point, 14) }), 8),
  }).refine((q) => (q.options.length > 2 && !!q.right) || q.parts.length > 0), 14).refine((q) => q.length > 0, 'write the questions, each with its answer'),
});
export type PaperAnswer = z.output<typeof paperAnswer>;
export const markAnswer = z.object({
  parts: list(z.object({ part: z.coerce.number().int().min(1).max(8), given: z.array(z.coerce.number().min(0).max(150)).catch([]) }), 8),
  good: list(words(300), 3), fix: list(words(400), 3), say: words(400).catch(''),
});
