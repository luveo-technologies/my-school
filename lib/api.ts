'use client';
/** Every call to the server goes through here. When there is no internet, the same tutor code runs in the browser. */
import { create } from 'zustand';
import type { AnswerPart, DoctorResult, Envelope, OutlineItem, Pace, PaperMark, PaperQuestion, QuestLevel, Scene, SlideElement, Standard, StartKitResult, TopicId, TranslationResult } from '@/types';
import type { Provider } from '@/lib/config';
import { readSecret, secretName } from '@/lib/storage/secrets';
import { builtInDoctor } from '@/lib/tutor/doctor';
import { builtInOutline, builtInScene, NO_ARTICLE } from '@/lib/tutor/outline';
import { factReply, localReply, wantsFact } from '@/lib/tutor/helpers';
import { articleFrom, freeSearch, type Found } from '@/lib/ai/web';
import { findArticle, quickFact, searchWords, type Article } from '@/lib/ai/wiki';
import { subjectPicture, type Picture } from '@/lib/content/drawings';
import { iconFor } from '@/lib/content/icons';
import { codeOf, isDrawn } from '@/lib/content/svg';
import { planWish, type PlanChange } from '@/lib/tutor/plan-chat';
import { guessTopic } from '@/lib/content/topics';
import type { ReplyContext } from '@/lib/tutor/reply';
import { builtInStartKit } from '@/lib/tutor/start-kit';
import { builtInTranslate } from '@/lib/tutor/translate';
import { weakTopics } from '@/stores/learning';
import { useSettings, type Job, type Service } from '@/stores/settings';

export interface ServerStatus {
  text: { provider: string; model: string } | null;
  image: boolean; tts: boolean; stt: boolean; search: boolean; docs: boolean; database: boolean; memory: 'folder' | 'database' | null; voice: boolean; locked: boolean;
}
/** Set when the server asks for the class access code. */
export const useServer = create<{ status: ServerStatus | null; askCode: boolean; load: () => Promise<void> }>()((set) => ({
  status: null,
  askCode: false,
  load: async () => {
    try {
      const r = await fetch('/api/status', { cache: 'no-store' });
      if (r.ok) set({ status: (await r.json()) as ServerStatus });
    } catch {
      set({ status: null });
    }
  },
}));

export async function aiFor(service: Service, job?: Job) {
  const s = useSettings.getState();
  const config = s.services[service];
  const provider: Provider | null = config.provider === 'server' ? null : config.provider;
  const key = !provider ? '' : await readSecret(secretName(service, provider));
  return {
    ...(key && provider ? { ai: { provider, key, baseUrl: config.baseUrl, model: config.model } } : {}),
    ...(job && s.jobs[job] ? { model: s.jobs[job] } : {}),
  };
}
/** Any model at all: the server's or the student's own. */
export function useHasAi(service: Service = 'text'): boolean {
  const own = useSettings((s) => s.services[service].provider !== 'server');
  const server = useServer((s) => (service === 'text' ? !!s.status?.text : !!s.status?.[service]));
  return own || server;
}
/** True when we know that no model will answer, so the built-in tutor can work right here in the browser. */
const noModel = (service: 'text' | 'search') => useSettings.getState().services[service].provider === 'server' && useServer.getState().status !== null && !useServer.getState().status![service];
export const tierNow = () => {
  const { research } = useSettings.getState();
  return research.on ? research.tier : ('T2' as const);
};
const learner = () => {
  const { locale, pace } = useSettings.getState();
  return { locale, pace, tier: tierNow(), weak: weakTopics() };
};

export class ApiError extends Error {}
class Offline extends Error {}

async function send(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Offline();
  }
  if (r.status === 401) {
    useServer.setState({ askCode: true });
    throw new Offline();
  }
  if (!r.ok) {
    const info = (await r.json().catch(() => null)) as { error?: string } | null;
    if (r.status >= 500 && !info?.error) throw new Offline();
    throw new ApiError(info?.error ?? 'Something went wrong. Try again.');
  }
  return r;
}
async function json<T>(path: string, body: unknown, offline: () => T | null, signal?: AbortSignal): Promise<T> {
  try {
    return (await (await send(path, body, signal)).json()) as T;
  } catch (error) {
    if (!(error instanceof Offline)) throw error;
    const local = offline();
    if (local) return local;
    throw new ApiError('This needs the internet. Try typing the question instead.');
  }
}

const seed = () => Math.floor(Math.random() * 1_000_000);
export type Photo = { mime: string; data: string };

export async function mistakeDoctor(question: string, working: string[], image?: Photo): Promise<Envelope<DoctorResult>> {
  const who = learner();
  const input = { question, working, tier: who.tier, weak: who.weak, seed: seed() };
  return json('/api/mistake-doctor', { ...input, ...who, image, ...(await aiFor('text', 'doctor')) }, () => (image ? null : builtInDoctor(input)));
}
export async function startKit(question: string): Promise<Envelope<StartKitResult>> {
  return json('/api/start-kit', { question, ...learner(), ...(await aiFor('text', 'start')) }, () => builtInStartKit(question));
}
export async function translateProblem(text: string): Promise<Envelope<TranslationResult>> {
  const { locale, pace } = learner();
  return json('/api/translate-problem', { text, locale, pace, ...(await aiFor('text', 'translate')) }, () => builtInTranslate(text));
}

async function lines(path: string, body: unknown, onLine: (line: Record<string, unknown>) => void, signal?: AbortSignal) {
  const r = await send(path, body, signal);
  const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (value) buffer += value;
    const rows = buffer.split('\n');
    buffer = rows.pop() ?? '';
    for (const row of rows) if (row.trim()) onLine(JSON.parse(row) as Record<string, unknown>);
    if (done) break;
  }
}

export interface OutlineAsk { prompt: string; interactive: boolean; material: string; sources: string; pace: Pace }
export interface OutlineEvents { start: (info: { title: string; topic: TopicId; engine: 'built-in' | 'model'; warning?: string; sources?: { title: string; url: string }[]; notes?: string }) => void; item: (item: OutlineItem) => void; /** The whole plan in its best order, when it is ready. */ all: (items: OutlineItem[]) => void }
function outlineHere(input: OutlineAsk & { locale: string; seed: number }, on: OutlineEvents, article: Article | null) {
  const plan = builtInOutline({ ...input, web: input.sources, article: article ?? undefined });
  on.start({ title: plan.title, topic: plan.topic, engine: 'built-in', ...(article ? { sources: [{ title: `${article.title} (Wikipedia)`, url: article.url }], notes: article.text } : input.sources ? {} : { warning: NO_ARTICLE }) });
  plan.items.forEach(on.item);
}
export async function streamOutline(ask: OutlineAsk, on: OutlineEvents, signal: AbortSignal): Promise<void> {
  const input = { ...ask, locale: learner().locale, seed: seed() };
  if (noModel('text') && !ask.material.trim() && guessTopic(ask.prompt) === 'other') {
    const article = await findArticle(ask.prompt).catch(() => undefined);
    signal.throwIfAborted();
    // Undefined means that this browser could not reach Wikipedia. Then the server tries.
    if (article !== undefined) return outlineHere(input, on, article);
  }
  try {
    let failed = '';
    await lines('/api/outline', { ...input, ...(await aiFor('text', 'lessons')) }, (line) => {
      if (line.type === 'start') on.start(line as never);
      if (line.type === 'item') on.item(line.item as OutlineItem);
      if (line.type === 'all') on.all(line.items as OutlineItem[]);
      if (line.type === 'error') failed = String(line.message);
    }, signal);
    if (failed) throw new ApiError(failed);
  } catch (error) {
    if (!(error instanceof Offline)) throw error;
    const plan = builtInOutline({ ...input, web: input.sources });
    on.start({ title: plan.title, topic: plan.topic, engine: 'built-in', ...(plan.topic === 'other' && !input.material && !input.sources ? { warning: 'You are offline. Lessons on other subjects need the internet or your own notes.' } : {}) });
    plan.items.forEach(on.item);
  }
}
export interface PageAsk { item: OutlineItem; topic: TopicId; courseTitle: string; pace: Pace; seed: number; material: string; earlier: string[]; used?: string[]; fresh?: boolean; change?: { before: string; wish: string } }
type PageAnswer = { scene: Scene; engine: 'built-in' | 'model'; warning?: string };
/** `onPeek` gets the words the AI is writing right now, for the page where the student waits. */
export async function makePage(ask: PageAsk, signal?: AbortSignal, onPeek?: (text: string) => void): Promise<PageAnswer> {
  const { locale } = learner();
  if (noModel('text')) return { scene: builtInScene(ask.item, ask), engine: 'built-in' };
  const once = async (change = ask.change): Promise<PageAnswer> => {
    let page: PageAnswer | undefined;
    let failed = '';
    try {
      await lines('/api/page', { ...ask, change, locale, ...(await aiFor('text', 'lessons')) }, (line) => {
        if (line.type === 'peek') onPeek?.(String(line.text));
        if (line.type === 'page') page = line as unknown as PageAnswer;
        if (line.type === 'error') failed = String(line.message);
      }, signal);
    } catch (error) {
      if (!(error instanceof Offline)) throw error;
      return { scene: builtInScene(ask.item, ask), engine: 'built-in' };
    }
    if (!page) throw new ApiError(failed || 'Something went wrong. Try again.');
    return page;
  };
  let page = await once();
  // With a model, a quiz, game or project is never quietly swapped for a slide. The student can press "Try again".
  const swapped = () => ask.item.type !== 'slide' && page.scene.content?.type === 'slide';
  if (swapped()) throw new ApiError('This page could not be made.');
  if (page.engine === 'model' && page.scene.content?.type === 'slide') return { ...page, scene: await checkPicture(page.scene, ask, signal) };
  if (page.engine !== 'model' || page.scene.content?.type === 'quiz') return page;
  // Pages with code are run first. The model gets one chance to repair its own page.
  const { faultIn, sourceOf } = await import('@/lib/project/try');
  let fault = await faultIn(page.scene);
  if (fault) {
    page = await once({ before: sourceOf(page.scene), wish: `${ask.change ? `${ask.change.wish}\n` : ''}${fault}` });
    fault = page.engine === 'model' ? await faultIn(page.scene) : null;
  }
  if (!fault) {
    const c = page.scene.content;
    if (c?.type === 'pbl' && c.project) delete (c.project as { solution?: string }).solution;
    return page;
  }
  if (ask.change) throw new ApiError('The new version did not work when the app tried it, so the old one stays.');
  page = { scene: builtInScene(ask.item, ask), engine: 'built-in' };
  if (swapped()) throw new ApiError('This page could not be made.');
  return { ...page, warning: 'The AI made a page that did not work when the app tried it, so a ready-made one is used.' };
}

export interface ChatAsk extends ReplyContext { mode: 'class' | 'study' | 'mentor'; history: { role: string; text: string }[]; material?: string; /** What a web search found, and what it searched for. */ web?: string; asked?: string }
export interface ChatEvents { turn: (role: string) => void; text: (text: string) => void; si?: (text: string) => void }
/** Streams a reply. Returns which engine answered. */
export async function chat(ask: ChatAsk, on: ChatEvents, signal?: AbortSignal): Promise<'built-in' | 'model'> {
  const { roles, locale } = useSettings.getState();
  let engine: 'built-in' | 'model' = 'built-in';
  if (noModel('text') && wantsFact(ask)) {
    const fact = await quickFact(ask.text).catch(() => null);
    if (fact) {
      for (const turn of factReply(fact)) {
        on.turn(turn.role);
        on.text(turn.text);
      }
      return engine;
    }
  }
  try {
    let failed = '';
    await lines('/api/chat', { ...ask, points: ask.points.slice(0, 20), history: ask.history.slice(-12), roles: roles.map(({ id, name, trait }) => ({ id, name, trait })), ...learner(), ...(await aiFor('text', ask.mode === 'mentor' ? 'mentor' : 'chat')) }, (line) => {
      if (line.type === 'turn') on.turn(String(line.role));
      if (line.type === 'text') on.text(String(line.text));
      if (line.type === 'si') on.si?.(String(line.text));
      if (line.type === 'done') engine = line.engine as typeof engine;
      if (line.type === 'error') failed = String(line.message);
    }, signal);
    if (failed) throw new ApiError(failed);
  } catch (error) {
    if (!(error instanceof Offline)) throw error;
    for (const turn of localReply(ask)) {
      on.turn(turn.role);
      on.text(locale === 'si' && turn.si ? turn.si : turn.text);
      if (turn.si && locale !== 'si') on.si?.(turn.si);
    }
  }
  return engine;
}
/** Finds web pages. Without a key the free search is asked right from this browser, and the server only when that fails. */
export async function webSearch(text: string, signal?: AbortSignal): Promise<Found & { skipped?: boolean; warning?: string }> {
  const query = text.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (noModel('search')) {
    const found = await freeSearch(query, signal);
    if (found) return found;
  }
  return json('/api/search', { query, ...(await aiFor('search')) }, () => ({ sources: [], notes: '', via: '', skipped: true }), signal);
}
/** What a quiz about a topic is made from. An article has more whole sentences than search results, so it goes first. */
export async function textAbout(topic: string): Promise<string> {
  const article = await findArticle(topic).catch(() => null);
  return article?.text ?? articleFrom((await webSearch(searchWords(topic) || topic)).notes)?.text ?? '';
}
/** The small chat next to a plan. Without a model it still understands adding, removing, moving and renaming. */
export async function planChat(ask: { text: string; title: string; prompt: string; items: OutlineItem[]; history: { role: string; text: string }[]; made?: boolean }): Promise<PlanChange> {
  const here = () => planWish(ask.text, ask.items, ask.title);
  if (noModel('text')) return here();
  const { locale, pace } = learner();
  const items = ask.items.map(({ title, type, want, points }) => ({ title, type, want, points }));
  return json('/api/plan-chat', { ...ask, items, history: ask.history.slice(-8), locale, pace, ...(await aiFor('text', 'lessons')) }, here);
}
export interface WorkAsk { project: string; brief: string; task: string; looksFor: string[]; text?: string; images?: Photo[] }
/** Null when no AI can look at it. Then students check their own work with the list. */
export async function checkWork(ask: WorkAsk): Promise<{ ok: boolean; good: string[]; fix: string[]; say: string } | null> {
  if (noModel('text')) return null;
  const { locale, pace } = learner();
  return json<{ ok: boolean; good: string[]; fix: string[]; say: string }>('/api/check-work', { ...ask, locale, pace, ...(await aiFor('text', 'mentor')) }, () => null).catch(() => null);
}
export interface DrawAsk { what: string; lesson: string; change?: { before: string; wish: string } }
/** A picture made with code by the text model. Each one is opened and measured first, and drawn once more when something is wrong. */
export async function drawPicture(ask: DrawAsk, signal?: AbortSignal, first?: Picture): Promise<Picture> {
  if (noModel('text')) {
    const own = ask.change ? null : subjectPicture(ask.what);
    if (own) return own;
    throw new ApiError('The app has no picture of that. Add an AI key in Settings and the AI draws anything you ask for.');
  }
  const { faultInPicture } = await import('@/lib/project/try');
  const once = async (change = ask.change) => json<Picture>('/api/draw', { ...ask, change, ...(await aiFor('text', 'lessons')) }, () => null, signal);
  let picture = first ?? (await once());
  const fault = await faultInPicture(picture.src);
  if (!fault) return picture;
  const again = await once({ before: codeOf(picture.src), wish: `${ask.change ? `${ask.change.wish}\n` : ''}${fault.why}` }).catch((e: unknown) => { if (fault.broken) throw e; return picture; });
  if (!(await faultInPicture(again.src))?.broken) picture = again;
  else if (fault.broken) throw new ApiError('The picture could not be made.');
  return picture;
}
/** The picture on an AI-made slide. When it cannot be saved, the words take the whole page. */
async function checkPicture(scene: Scene, ask: PageAsk, signal?: AbortSignal): Promise<Scene> {
  const c = scene.content;
  const picture = c?.type === 'slide' ? c.elements.find((e) => e.type === 'image') : undefined;
  if (c?.type !== 'slide' || picture?.type !== 'image' || !isDrawn(picture.src)) return scene;
  const good = await drawPicture({ what: `${scene.title}: ${picture.alt}`.slice(0, 600), lesson: ask.courseTitle }, signal, { src: picture.src, alt: picture.alt }).catch(() => null);
  if (good) return { ...scene, content: { ...c, elements: c.elements.map((e) => (e === picture ? { ...picture, ...good } : e)) } };
  // Without the picture, a large icon keeps the page in balance.
  const s = Math.min(picture.w, picture.h) * 0.62;
  const icon: SlideElement = { id: picture.id, type: 'icon', name: iconFor(`${scene.title} ${picture.alt}`) ?? 'sparkles', tone: 'primary', plate: 'soft', x: picture.x + (picture.w - s) / 2, y: picture.y + (picture.h - s) / 2, w: s, h: s };
  return { ...scene, content: { ...c, elements: c.elements.map((e) => (e === picture ? icon : e)) }, actions: scene.actions.filter((a) => !('elementId' in a) || a.elementId !== picture.id) };
}
export async function makeImage(prompt: string): Promise<string> {
  const r = await json<{ dataUrl: string }>('/api/image', { prompt, ...(await aiFor('image')) }, () => null);
  return r.dataUrl;
}

/* ---------- Daily quests and papers ---------- */
/** Null when no AI can do it, so that the caller makes it from the text itself. */
async function orNull<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T | null> {
  if (noModel('text')) return null;
  try {
    return await json<T>(path, body, () => null, signal);
  } catch (error) {
    if (signal?.aborted) throw error;
    return null;
  }
}
export interface LevelAsk { subject: string; title: string; text: string; level: string; step: number; language: string }
export const aiLevel = async (ask: LevelAsk, signal?: AbortSignal) => { const { locale, pace } = learner(); return orNull<QuestLevel>('/api/daily', { ...ask, locale, pace, ...(await aiFor('text', 'lessons')) }, signal); };
export interface PartAsk { subject: string; subjectKind: string; standard: Standard; grade: number; exam?: string; language: 'en' | 'si' | 'ta'; part: string; kind: string; count: number; marks: number; options: 4 | 5; units: { title: string; text: string; weak?: boolean; wrong?: string[] }[]; used: string[] }
export const aiQuestions = async (ask: PartAsk, signal?: AbortSignal) => (await orNull<{ questions: PaperQuestion[] }>('/api/paper', { ...ask, ...(await aiFor('text', 'lessons')) }, signal))?.questions ?? null;
export interface MarkAsk { level: string; prompt: string; parts: (AnswerPart & { wrote: string })[]; images: Photo[] }
export const aiMark = async (ask: MarkAsk) => { const { locale, pace } = learner(); return orNull<PaperMark>('/api/mark', { ...ask, locale, pace, ...(await aiFor('text', 'mentor')) }); };
/** True when an AI may answer. The student's own key or one on the server. */
export const mayAsk = () => !noModel('text');
