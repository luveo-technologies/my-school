'use client';
/** Making a class: plan first, then pages. Keeps going while the student is already in the classroom, and picks up after a reload. */
import { toast } from 'sonner';
import { create } from 'zustand';
import type { Make, Course, GenerationRun, Material, OutlineItem, Pace, Scene, TopicId } from '@/types';
import { isGame } from '@/lib/content/kinds';
import { materialOf, PAGE_OF, usedIn } from '@/lib/content/make';
import { say } from '@/lib/i18n';
import { hostOf } from '@/lib/ai/web';
import { searchWords } from '@/lib/ai/wiki';
import { makePage, planChat, streamOutline, webSearch } from '@/lib/api';
import { applyChange } from '@/lib/tutor/plan-chat';
import { db, newId } from '@/lib/storage/db';
import { useLibrary } from './library';
import { useSettings } from './settings';

interface Store {
  run: GenerationRun | null;
  title: string;
  topic: TopicId;
  engine: 'built-in' | 'model';
  warning: string;
  planning: boolean;
  /** Course ids whose pages are being written right now. */
  busy: string[];
  /** What is happening to each page right now: the words the AI is writing, and since when. */
  live: Record<string, { text: string; since: number }>;
  open: (id: string) => Promise<boolean>;
  /** Opens the plan a lesson was made from. A lesson without one, for example from a file, gets an empty plan to talk about. */
  openFor: (course: Course) => Promise<void>;
  search: () => Promise<void>;
  plan: () => Promise<void>;
  patch: (patch: Partial<GenerationRun>) => Promise<void>;
  setOutline: (outline: OutlineItem[]) => void;
  /** The small chat next to the plan. */
  talk: (text: string) => Promise<void>;
  talking: boolean;
  begin: () => Promise<string>;
}
let abort: AbortController | null = null;
const materialsOf = async (ids: string[]) => (await db.materials.bulkGet(ids)).filter((m): m is Material => !!m);
const textOf = (list: Material[]) => list.filter((m) => m.text).map((m) => `${m.name}\n${m.text}`).join('\n\n').slice(0, 60_000);

export async function newRun(input: { prompt: string; interactive: boolean; materialIds: string[]; search: boolean; pace?: Pace }): Promise<string> {
  const { locale, pace, roles } = useSettings.getState();
  const run: GenerationRun = { id: newId('g'), prompt: input.prompt, locale, pace: input.pace ?? pace, interactive: input.interactive, roles, materialIds: input.materialIds, outline: [], step: input.search ? 'search' : 'roles', sources: [], courseId: null, createdAt: Date.now() };
  await db.runs.put(run);
  return run.id;
}
/** Names for a page before the AI or the app has given it one. */
export const MAKE_NAMES: Record<Make, string> = { slide: 'New slide', quiz: 'New quiz', simulation: 'New simulation', game: 'New game', code: 'New code page', project: 'New project' };
export const useRun = create<Store>()((set, get) => ({
  run: null, title: '', topic: 'other', engine: 'built-in', warning: '', planning: false, talking: false, busy: [], live: {},
  open: async (id) => {
    const run = await db.runs.get(id);
    if (!run) return false;
    if (get().run?.id !== id) set({ run, title: '', topic: 'other', warning: '', planning: false });
    return true;
  },
  openFor: async (course) => {
    if (get().run?.courseId === course.id) return;
    const run = (await db.runs.toArray()).find((r) => r.courseId === course.id) ?? { id: `g-${course.id}`, prompt: course.prompt || course.title, locale: course.locale, pace: course.pace, interactive: true, roles: course.roles, materialIds: [], outline: [], step: 'done' as const, sources: [], courseId: course.id, createdAt: Date.now() };
    set({ run, title: course.title, topic: course.topic, engine: course.engine, warning: '', planning: false });
  },
  patch: async (patch) => {
    const run = get().run;
    if (!run) return;
    const next = { ...run, ...patch };
    set({ run: next });
    await db.runs.put(next);
  },
  search: async () => {
    const { run, patch } = get();
    if (!run) return;
    try {
      // "Teach me photosynthesis in 10 minutes" finds pages about minutes. Only the topic is searched for.
      const r = await webSearch(searchWords(run.prompt) || run.prompt);
      const web = r.notes ? { sources: r.sources.slice(0, 6), notes: r.notes } : undefined;
      await patch({ sources: web?.sources ?? [], notes: web?.notes, web, step: 'roles' });
      set({ warning: web ? r.warning ?? '' : 'No website was found, so this plan is made without the web.' });
    } catch {
      set({ warning: 'The web search did not work, so this plan is made without the web.' });
      await patch({ step: 'roles' });
    }
  },
  plan: async () => {
    const { run, patch } = get();
    if (!run) return;
    abort?.abort();
    abort = new AbortController();
    const mine = abort;
    set({ planning: true });
    await patch({ step: 'outline', outline: [], chat: [], error: undefined });
    try {
      const material = textOf(await materialsOf(run.materialIds));
      const { web } = run;
      let article = false;
      await streamOutline(
        { prompt: run.prompt, interactive: run.interactive, material, sources: web?.notes ?? '', pace: run.pace },
        {
          start: ({ title, topic, engine, warning, sources, notes }) => { set({ title, topic, engine, ...(warning ? { warning } : {}) }); article = !!notes; void patch({ outline: [], ...(notes ? { notes: [notes, web?.notes].filter(Boolean).join('\n'), sources: [...(sources ?? []), ...(web?.sources ?? [])] } : {}) }); },
          item: (item) => set((s) => ({ run: s.run && { ...s.run, outline: [...s.run.outline, item] } })),
          all: (outline) => set((s) => ({ run: s.run && { ...s.run, outline } })),
        },
        mine.signal,
      );
      const { outline, sources } = get().run!;
      // An AI reads every page. Without one only some sentences are used, and only their websites are named.
      const used = (url: string) => (!article && !material && get().topic === 'other') || outline.some((o) => o.points.some((p) => p.startsWith(`${hostOf(url)}: `)));
      await patch({ outline, ...(web && get().engine === 'built-in' ? { sources: sources.filter((s) => !web.sources.some((w) => w.url === s.url) || used(s.url)) } : {}) });
    } catch (error) {
      if (mine.signal.aborted) return;
      await patch({ step: 'failed', error: error instanceof Error ? error.message : 'The plan could not be made.' });
    }
    set({ planning: false });
  },
  setOutline: (outline) => void get().patch({ outline }),
  talk: async (text) => {
    const { run, title, patch, talking } = get();
    if (!run || talking) return;
    const chat = run.chat ?? [];
    set({ talking: true });
    await patch({ chat: [...chat, { role: 'student', text }] });
    try {
      const now = get().run!;
      // After the approval the lesson exists already. New pages go straight into it.
      const course = now.courseId ? useLibrary.getState().courses.find((c) => c.id === now.courseId) : undefined;
      const items = course ? course.scenes.map((s): OutlineItem => ({ type: s.content?.type ?? 'slide', ...now.outline.find((o) => o.id === s.id), id: s.id, title: s.title, points: s.points.slice(0, 6) })) : now.outline;
      const change = await planChat({ text, title: title || course?.title || run.prompt.slice(0, 80), prompt: run.prompt, items, history: chat, made: !!course });
      if (course) {
        const plans = change.add.map((a) => ({ ...a, id: newId('x') }));
        if (plans.length) {
          const next = applyChange(items, { ...change, add: plans, change: [], remove: [], move: [] }, () => newId('x'));
          const known = new Map(useLibrary.getState().courses.find((c) => c.id === course.id)!.scenes.map((s) => [s.id, s]));
          const scenes = next.map((i): Scene => known.get(i.id) ?? { id: i.id, title: i.title, points: i.points, status: 'pending', topic: course.topic, actions: [], plan: i });
          await useLibrary.getState().save({ ...useLibrary.getState().courses.find((c) => c.id === course.id)!, scenes });
          for (const s of scenes) if (!known.has(s.id)) void writePages(course.id, s.id);
        }
      } else set((s) => ({ run: s.run && { ...s.run, outline: applyChange(s.run.outline, change, () => newId('p')) } }));
      await patch({ chat: [...(get().run!.chat ?? []), { role: 'teacher', text: change.say }] });
    } catch (error) {
      await patch({ chat: [...(get().run!.chat ?? []), { role: 'teacher', text: error instanceof Error ? error.message : 'That did not work. Try again.' }] });
    }
    set({ talking: false });
  },
  begin: async () => {
    const { run, title, topic, engine, patch } = get();
    if (!run) throw new Error('No class to make.');
    if (run.courseId) return run.courseId;
    const pictures = (await materialsOf(run.materialIds)).filter((m) => m.dataUrl);
    const now = Date.now();
    const course: Course = {
      id: newId('c'), title: title || run.prompt.slice(0, 60), prompt: run.prompt, topic, locale: run.locale, pace: run.pace, roles: run.roles, folderId: null, source: 'generated', engine, ...(run.sources.length ? { sources: run.sources } : {}), createdAt: now, updatedAt: now,
      scenes: [
        ...run.outline.map((o): Scene => ({ id: o.id, title: o.title, points: o.points, status: 'pending', topic, actions: [] })),
        ...pictures.map((m): Scene => ({ id: `pic-${m.id}`, title: m.name, points: [], status: 'ready', topic, actions: [], content: { type: 'slide', background: 'paper', elements: [{ id: 'title', type: 'text', x: 56, y: 28, w: 888, h: 48, text: m.name, size: 28, weight: 600 }, { id: 'picture', type: 'image', x: 56, y: 88, w: 888, h: 440, src: m.dataUrl!, alt: m.name }] } })),
      ],
    };
    await useLibrary.getState().save(course);
    await patch({ courseId: course.id, step: 'pages' });
    void writePages(course.id);
    return course.id;
  },
}));

/** Writes every page that is still waiting, two at a time. Safe to call again at any moment. */
export async function writePages(courseId: string, onlyId?: string): Promise<void> {
  const job = onlyId ? `${courseId}/${onlyId}` : courseId;
  if (useRun.getState().busy.includes(job)) return;
  const find = () => useLibrary.getState().courses.find((c) => c.id === courseId);
  const run = (await db.runs.toArray()).find((r) => r.courseId === courseId);
  const course = find();
  if (!course) return;
  const todo = course.scenes.filter((s) => (onlyId ? s.id === onlyId : s.status === 'pending' && !useRun.getState().busy.includes(`${courseId}/${s.id}`)));
  if (!todo.length) return;
  useRun.setState((s) => ({ busy: [...s.busy, job] }));
  const material = run ? [textOf(await materialsOf(run.materialIds)).slice(0, run.notes ? 5500 : 60_000), run.notes ?? ''].filter(Boolean).join('\n\n') : '';
  const seed = Math.floor(Math.random() * 1e6);
  const work = async () => {
    for (let scene = todo.shift(); scene; scene = todo.shift()) {
      const waiting = scene;
      const item: OutlineItem = waiting.plan ?? run?.outline.find((o) => o.id === waiting.id) ?? { id: waiting.id, title: waiting.title, type: 'slide', points: waiting.points };
      const lib = useLibrary.getState();
      // A project uses the whole lesson, so it gets the plan of every page.
      const lesson = item.type === 'pbl' ? `${course.scenes.filter((s) => s !== waiting).map((s) => `== ${s.title} ==\n${s.points.join('\n')}`).join('\n')}\n${material}` : material;
      const began = Date.now();
      const live = (text: string) => useRun.setState((s) => ({ live: { ...s.live, [waiting.id]: { text, since: began } } }));
      live('');
      try {
        const page = await makePage({ item, topic: course.topic, courseTitle: course.title, pace: course.pace, seed, material: (waiting.plan ? materialOf(course) : lesson).slice(0, 20_000), fresh: !!waiting.plan, used: waiting.plan ? usedIn(course.scenes) : [], earlier: course.scenes.slice(0, course.scenes.indexOf(waiting)).map((s) => s.title) }, undefined, live);
        await lib.patchScene(courseId, { ...page.scene, id: waiting.id, status: 'ready', ...(waiting.plan ? { plan: waiting.plan } : {}) });
        if (page.warning) useRun.setState({ warning: page.warning });
        if (page.warning && waiting.plan) toast(say(page.warning));
      } catch {
        await lib.patchScene(courseId, { ...waiting, status: 'failed' });
      }
      useRun.setState((s) => { const rest = { ...s.live }; delete rest[waiting.id]; return { live: rest }; });
    }
  };
  await Promise.all([work(), work()]);
  useRun.setState((s) => ({ busy: s.busy.filter((b) => b !== job) }));
  if (run) await db.runs.update(run.id, { step: 'done' });
}

/** Adds one page after another one, asked for in class. Gives its place in the lesson. */
export async function addPage(courseId: string, after: number, want: Make, wish: string): Promise<number> {
  const course = useLibrary.getState().courses.find((c) => c.id === courseId)!;
  const plan: OutlineItem = { id: newId('x'), title: '', points: wish.trim() ? [wish.trim().slice(0, 600)] : [], ...PAGE_OF[want] };
  const scenes = [...course.scenes];
  scenes.splice(after + 1, 0, { id: plan.id, title: say(MAKE_NAMES[want]), points: plan.points, status: 'pending', topic: course.topic, actions: [], plan });
  await useLibrary.getState().save({ ...course, scenes });
  void writePages(courseId, plan.id);
  return after + 1;
}
/** Asks the AI for a new version of one page. The old one stays when the new one does not work. */
export async function changePage(courseId: string, sceneId: string, wish: string): Promise<void> {
  const course = useLibrary.getState().courses.find((c) => c.id === courseId)!;
  const scene = course.scenes.find((s) => s.id === sceneId)!;
  const c = scene.content!;
  const { sourceOf } = await import('@/lib/project/try');
  const at = course.scenes.indexOf(scene);
  // Pictures are long, so the AI only hears what they show.
  const before = c.type === 'slide' ? JSON.stringify({ title: scene.title, ground: c.background, elements: c.elements.map((e) => (e.type === 'image' ? { ...e, src: undefined } : e)), said: scene.actions.flatMap((a) => (a.type === 'SPEAK' ? [`${a.role}: ${a.text}`] : [])) }).slice(0, 40_000) : c.type === 'pbl' && c.project?.quest ? JSON.stringify({ title: c.project.title, brief: c.brief, ...c.project.quest }) : sourceOf(scene);
  const item: OutlineItem = { id: scene.id, title: scene.title, points: scene.points, ...(c.type === 'interactive' ? { type: 'interactive', want: isGame(c) ? 'game' : 'simulation' } : { type: c.type }) };
  const page = await makePage({ item, topic: course.topic, courseTitle: course.title, pace: course.pace, seed: Math.floor(Math.random() * 1e6), material: materialOf(course), earlier: course.scenes.slice(0, at).map((s) => s.title), change: { before, wish } });
  if (page.engine !== 'model') throw new Error(page.warning || 'The AI did not answer. The page stays as it was.');
  await useLibrary.getState().patchScene(courseId, { ...scene, ...page.scene, id: scene.id });
}
