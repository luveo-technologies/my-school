'use client';
/** Making a class: plan first, then pages. Keeps going while the student is already in the classroom, and picks up after a reload. */
import { toast } from 'sonner';
import { create } from 'zustand';
import type { Make, Course, GenerationRun, Material, OutlineItem, Pace, Scene, TopicId } from '@/types';
import { isGame } from '@/lib/content/kinds';
import { materialOf, PAGE_OF, usedIn } from '@/lib/content/make';
import { say } from '@/lib/i18n';
import { hostOf } from '@/lib/ai/web';
import { makePage, planChat, streamOutline } from '@/lib/api';
import { applyChange } from '@/lib/tutor/plan-chat';
import { cleanTitle } from '@/lib/tutor/outline';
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
  plan: () => Promise<void>;
  patch: (patch: Partial<GenerationRun>) => Promise<void>;
  setOutline: (outline: OutlineItem[]) => void;
  /** The small chat next to the plan. */
  talk: (text: string) => Promise<void>;
  talking: boolean;
  searching: boolean;
  begin: () => Promise<string>;
}
let planJob: { id: string; controller: AbortController } | null = null;
const materialsOf = async (ids: string[]) => (await db.materials.bulkGet(ids)).filter((m): m is Material => !!m);
const textOf = (list: Material[]) => list.filter((m) => m.text).map((m) => `${m.name}\n${m.text}`).join('\n\n').slice(0, 60_000);

export async function newRun(input: { prompt: string; interactive: boolean; materialIds: string[]; pace?: Pace; sources?: { title: string; url: string }[] }): Promise<string> {
  planJob?.controller.abort();
  planJob = null;
  const { locale, pace, roles } = useSettings.getState();
  const run: GenerationRun = { id: newId('g'), prompt: input.prompt, locale, pace: input.pace ?? pace, interactive: input.interactive, roles, materialIds: input.materialIds, outline: [], step: 'roles', sources: input.sources ?? [], courseId: null, createdAt: Date.now() };
  await db.runs.put(run);
  return run.id;
}
/** Names for a page before the AI or the app has given it one. */
export const MAKE_NAMES: Record<Make, string> = { slide: 'New slide', quiz: 'New quiz', simulation: 'New simulation', game: 'New game', code: 'New code page', project: 'New project' };
export const useRun = create<Store>()((set, get) => ({
  run: null, title: '', topic: 'other', engine: 'built-in', warning: '', planning: false, talking: false, searching: false, busy: [], live: {},
  open: async (id) => {
    const run = await db.runs.get(id);
    if (!run) return false;
    if (get().run?.id !== id) {
      planJob?.controller.abort();
      planJob = null;
      set({ run, title: '', topic: 'other', warning: '', planning: false, searching: false });
    }
    return true;
  },
  openFor: async (course) => {
    if (get().run?.courseId === course.id) return;
    const run = (await db.runs.toArray()).find((r) => r.courseId === course.id) ?? { id: `g-${course.id}`, prompt: course.prompt || course.title, locale: course.locale, pace: course.pace, interactive: true, roles: course.roles, materialIds: [], outline: [], step: 'done' as const, sources: [], courseId: course.id, createdAt: Date.now() };
    set({ run, title: course.title, topic: course.topic, engine: course.engine, warning: '', planning: false, searching: false });
  },
  patch: async (patch) => {
    const run = get().run;
    if (!run) return;
    const next = { ...run, ...patch };
    // A slower request from an older run must not replace the run now on screen.
    if (get().run?.id === run.id) set({ run: next });
    await db.runs.put(next);
  },
  plan: async () => {
    const { run } = get();
    if (!run) return;
    const runId = run.id;
    planJob?.controller.abort();
    const controller = new AbortController();
    planJob = { id: runId, controller };
    const update = async (value: Partial<GenerationRun>) => { if (get().run?.id === runId) await get().patch(value); };
    const current = () => get().run?.id === runId;
    if (current()) set({ planning: true, searching: false, warning: '' });
    try {
      await update({ step: 'outline', outline: [], chat: [], error: undefined });
      if (!current() || controller.signal.aborted) return;
      const material = textOf(await materialsOf(run.materialIds));
      if (!current() || controller.signal.aborted) return;
      // Search may have finished while the uploaded files were being read.
      const web = get().run?.web;
      let article = false;
      await streamOutline(
        { prompt: run.prompt, interactive: run.interactive, material, sources: get().run?.notes ?? web?.notes ?? '', pace: run.pace },
        {
          searching: (searching) => { if (current()) set({ searching }); },
          warning: (warning) => { if (current()) set({ warning }); },
          start: ({ title, topic, engine, warning: problem, sources, notes, asked: searchAsked }) => {
            if (!current()) return;
            set({ title, topic, engine, ...(problem ? { warning: problem } : {}) });
            article = !!notes;
            const previousNotes = run.notes || run.web?.notes || '';
            const allNotes = [notes, previousNotes].filter((note, i, all) => note && all.indexOf(note) === i).join('\n');
            const allSources = [...(sources ?? []), ...(run.web?.sources ?? []), ...run.sources].filter((source, i, all) => all.findIndex((other) => other.url === source.url) === i);
            const askedForWeb = searchAsked || run.web?.asked || '';
            void update({ outline: [], ...(notes ? { notes: allNotes, sources: allSources, web: { notes: allNotes, sources: allSources, ...(askedForWeb ? { asked: askedForWeb } : {}) } } : {}) });
          },
          item: (item) => { if (current()) set((s) => ({ run: s.run && { ...s.run, outline: [...s.run.outline, item] } })); },
          all: (outline, found) => {
            if (!current()) return;
            const currentRun = get().run!;
            const next = { ...currentRun, outline };
            if (found?.notes) {
              const notes = [currentRun.notes, found.notes].filter(Boolean).join('\n').slice(0, 24_000);
              const sources = [...currentRun.sources, ...(currentRun.web?.sources ?? []), ...(found.sources ?? [])].filter((source, i, all) => all.findIndex((other) => other.url === source.url) === i);
              const asked = found.asked || currentRun.web?.asked || '';
              next.notes = notes;
              next.sources = sources;
              next.web = { notes, sources, ...(asked ? { asked } : {}) };
            }
            set({ run: next });
          },
        },
        controller.signal,
      );
      if (!current() || controller.signal.aborted) return;
      const { outline, sources, notes, web: currentWeb } = get().run!;
      // An AI reads every page. Without one only some sentences are used, and only their websites are named.
      const used = (url: string) => (!article && !material && get().topic === 'other') || outline.some((o) => o.points.some((p) => p.startsWith(`${hostOf(url)}: `)));
      const keptSources = currentWeb && get().engine === 'built-in' ? sources.filter((s) => !currentWeb.sources.some((w) => w.url === s.url) || used(s.url)) : sources;
      // Persist notes and citations returned by an AI tool search. Page writing
      // reads the saved run, so keeping them only in Zustand would lose them.
      await update({ outline, notes, sources: keptSources, ...(currentWeb ? { web: { ...currentWeb, sources: keptSources } } : {}) });
    } catch (error) {
      if (controller.signal.aborted || !current()) return;
      await update({ step: 'failed', error: error instanceof Error ? error.message : 'The plan could not be made.' });
    } finally {
      if (planJob?.id === runId && planJob.controller === controller) {
        planJob = null;
        if (current()) set({ planning: false, searching: false });
      }
    }
  },
  setOutline: (outline) => void get().patch({ outline }),
  talk: async (text) => {
    const { run, title, patch, talking } = get();
    if (!run || talking) return;
    const chat = run.chat ?? [];
    let sources: { title: string; url: string }[] = [];
    let savedSources: { title: string; url: string }[] = [...(run.web?.sources ?? []), ...run.sources].filter((source, i, all) => all.findIndex((other) => other.url === source.url) === i);
    let web = run.notes || run.web?.notes || '';
    let asked = run.web?.asked ?? '';
    set({ talking: true, searching: false });
    await patch({ chat: [...chat, { role: 'student', text }] });
    try {
      const now = get().run!;
      savedSources = [...(now.web?.sources ?? []), ...now.sources].filter((source, i, all) => all.findIndex((other) => other.url === source.url) === i);
      web = now.notes || now.web?.notes || '';
      asked = now.web?.asked ?? '';
      // After the approval the lesson exists already. New pages go straight into it.
      const course = now.courseId ? useLibrary.getState().courses.find((c) => c.id === now.courseId) : undefined;
      const items = course ? course.scenes.map((s): OutlineItem => ({ type: s.content?.type ?? 'slide', ...now.outline.find((o) => o.id === s.id), id: s.id, title: s.title, points: s.points.slice(0, 6) })) : now.outline;
      const change = await planChat({ text, title: title || course?.title || run.prompt.slice(0, 80), prompt: run.prompt, items, history: chat, made: !!course, web, asked,
        onSearching: (searching) => set({ searching }),
        onWarning: (warning) => toast(warning),
        onSources: (found) => {
          sources = found;
          savedSources = [...savedSources, ...found].filter((source, i, all) => all.findIndex((other) => other.url === source.url) === i);
        },
        onWeb: (nextWeb, nextAsked) => { web = nextWeb; asked = nextAsked; },
      });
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
      const latest = get().run!;
      const oldWeb = latest.notes || latest.web?.notes || '';
      const webChanged = web !== oldWeb || asked !== (latest.web?.asked ?? '') || sources.length > 0;
      await patch({ chat: [...(latest.chat ?? []), { role: 'teacher', text: change.say, ...(sources.length ? { sources } : {}) }], ...(webChanged ? { notes: web || undefined, web: web ? { notes: web, sources: savedSources, ...(asked ? { asked } : {}) } : undefined } : {}) });
    } catch (error) {
      await patch({ chat: [...(get().run!.chat ?? []), { role: 'teacher', text: error instanceof Error ? error.message : 'That did not work. Try again.' }] });
    }
    set({ talking: false, searching: false });
  },
  begin: async () => {
    const { run, title, topic, engine, patch } = get();
    if (!run) throw new Error('No class to make.');
    if (run.courseId) return run.courseId;
    if (get().run?.id !== run.id) throw new Error('This class is no longer open.');
    // Starting a lesson never starts a search. Only an explicit chat/tool search
    // can add notes, and the outline route enforces the same rule on the server.
    const latest = get().run ?? run;
    const pictures = (await materialsOf(latest.materialIds)).filter((m) => m.dataUrl);
    const now = Date.now();
    const course: Course = {
      id: newId('c'), title: cleanTitle(title || latest.prompt), prompt: latest.prompt, topic, locale: latest.locale, pace: latest.pace, roles: latest.roles, folderId: null, source: 'generated', engine, ...(latest.sources.length ? { sources: latest.sources } : {}), createdAt: now, updatedAt: now,
      scenes: [
        ...latest.outline.map((o): Scene => ({ id: o.id, title: o.title, points: o.points, status: 'pending', topic, actions: [] })),
        ...pictures.map((m): Scene => ({ id: `pic-${m.id}`, title: m.name, points: [], status: 'ready', topic, actions: [], content: { type: 'slide', background: 'paper', elements: [{ id: 'title', type: 'text', x: 56, y: 28, w: 888, h: 48, text: m.name, size: 28, weight: 600 }, { id: 'picture', type: 'image', x: 56, y: 88, w: 888, h: 440, src: m.dataUrl!, alt: m.name }] } })),
      ],
    };
    await useLibrary.getState().save(course);
    await patch({ courseId: course.id, step: 'pages' });
    void writePages(course.id);
    return course.id;
  },
}));

/** One writer per course. Calls made while a page is streaming wait their turn. */
const pageQueues = new Map<string, Promise<void>>();

/** Writes every page that is still waiting, one at a time. Safe to call again at any moment. */
export function writePages(courseId: string, onlyId?: string): Promise<void> {
  const previous = pageQueues.get(courseId) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(() => writePagesNow(courseId, onlyId));
  pageQueues.set(courseId, next);
  const done = () => { if (pageQueues.get(courseId) === next) pageQueues.delete(courseId); };
  void next.then(done, done);
  return next;
}

async function writePagesNow(courseId: string, onlyId?: string): Promise<void> {
  const job = onlyId ? `${courseId}/${onlyId}` : courseId;
  if (useRun.getState().busy.includes(job)) return;
  const find = () => useLibrary.getState().courses.find((c) => c.id === courseId);
  const run = (await db.runs.toArray()).find((r) => r.courseId === courseId);
  const course = find();
  if (!course) return;
  const todo = course.scenes.filter((s) => {
    if (onlyId) return s.id === onlyId && (s.status === 'pending' || s.status === 'failed');
    return s.status === 'pending' && !useRun.getState().busy.includes(`${courseId}/${s.id}`);
  });
  if (!todo.length) return;
  useRun.setState((s) => ({ busy: [...s.busy, job] }));
  try {
    const material = run ? [textOf(await materialsOf(run.materialIds)).slice(0, run.notes ? 5500 : 60_000), run.notes ?? ''].filter(Boolean).join('\n\n') : '';
    const seed = Math.floor(Math.random() * 1e6);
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
      } finally {
        useRun.setState((s) => { const rest = { ...s.live }; delete rest[waiting.id]; return { live: rest }; });
      }
      // Let the finished page paint before the next one starts. This also makes
      // an instant built-in response feel like a sequence of pages being made.
      if (todo.length) await new Promise((resolve) => setTimeout(resolve, 350));
    }
    if (run) await db.runs.update(run.id, { step: 'done' });
  } finally {
    useRun.setState((s) => ({ busy: s.busy.filter((b) => b !== job) }));
  }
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
