'use client';
/** Every call to the server goes through here. When there is no internet, the same tutor code runs in the browser. */
import { create } from 'zustand';
import type { ActionDraft, AnswerPart, DoctorResult, Envelope, ExistingPaper, OutlineItem, Pace, PaperMark, PaperQuestion, QuestLevel, Scene, SlideElement, Standard, StartKitResult, TextbookLanguage, TopicId, TranslationResult } from '@/types';
import type { Provider } from '@/lib/config';
import { readSecret, secretName } from '@/lib/storage/secrets';
import { builtInDoctor } from '@/lib/tutor/doctor';
import { builtInOutline, builtInScene } from '@/lib/tutor/outline';
import { localReply } from '@/lib/tutor/helpers';
import { deepSearch, type Found } from '@/lib/ai/web';
import { subjectPicture, type Picture } from '@/lib/content/drawings';
import { iconFor } from '@/lib/content/icons';
import { codeOf, isDrawn } from '@/lib/content/svg';
import { planWish, type PlanChange } from '@/lib/tutor/plan-chat';
import type { ReplyContext } from '@/lib/tutor/reply';
import { builtInStartKit } from '@/lib/tutor/start-kit';
import { builtInTranslate } from '@/lib/tutor/translate';
import { weakTopics } from '@/stores/learning';
import { useSettings, type Job, type Service } from '@/stores/settings';

export interface ServerStatus {
  text: { provider: string; model: string } | null;
  image: boolean; tts: boolean; stt: boolean; search: boolean; docs: boolean; database: boolean; memory: 'folder' | 'database' | null; voice: boolean; locked: boolean;
  /** Names of server-saved user keys; values are never sent to the browser. */
  savedSecrets?: string[];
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
  const name = provider ? secretName(service, provider) : '';
  const savedOnServer = !!provider && !!useServer.getState().status?.savedSecrets?.includes(name);
  // A server copy is the latest shared copy. Do not send an older browser copy
  // when the browser only needs to refer to the server's private value.
  const key = !provider || savedOnServer ? '' : await readSecret(name);
  return {
    ...(provider && (key || savedOnServer) ? { ai: { provider, service, key, baseUrl: config.baseUrl, model: config.model } } : {}),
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
    if (done) {
      // A server may end the stream without a final newline.
      if (buffer.trim()) onLine(JSON.parse(buffer) as Record<string, unknown>);
      break;
    }
  }
}

export interface OutlineAsk { prompt: string; interactive: boolean; material: string; sources: string; pace: Pace }
export interface OutlineEvents {
  start: (info: { title: string; topic: TopicId; engine: 'built-in' | 'model'; warning?: string; sources?: { title: string; url: string }[]; notes?: string; asked?: string }) => void;
  item: (item: OutlineItem) => void;
  /** The whole plan, plus notes returned by an explicit AI tool search. */
  all: (items: OutlineItem[], info?: { notes?: string; sources?: { title: string; url: string }[]; asked?: string }) => void;
  searching?: (searching: boolean) => void;
  warning?: (warning: string) => void;
}
export async function streamOutline(ask: OutlineAsk, on: OutlineEvents, signal: AbortSignal): Promise<void> {
  const input = { ...ask, locale: learner().locale, seed: seed() };
  // New lessons never search Wikipedia or the web behind the student's back.
  // A web search happens only when the student asks, or the AI explicitly requests it.
  try {
    let failed = '';
    await lines('/api/outline', { ...input, ...(await aiFor('text', 'lessons')) }, (line) => {
      if (line.type === 'start') on.start(line as never);
      if (line.type === 'item') on.item(line.item as OutlineItem);
      if (line.type === 'all') on.all(line.items as OutlineItem[], { notes: typeof line.notes === 'string' ? line.notes : undefined, sources: line.sources as { title: string; url: string }[] | undefined, asked: typeof line.asked === 'string' ? line.asked : undefined });
      if (line.type === 'searching') on.searching?.(Boolean(line.searching));
      if (line.type === 'warning') on.warning?.(String(line.warning));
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

export interface SearchEvents {
  searching?: (searching: boolean) => void;
  warning?: (warning: string) => void;
  sources?: (sources: { title: string; url: string }[]) => void;
}
export interface ChatAsk extends ReplyContext {
  mode: 'class' | 'study' | 'mentor'; history: { role: string; text: string }[]; material?: string;
  /** What a web search found, and what it searched for. */ web?: string; asked?: string;
  /** The current slide and board, used to answer classroom requests accurately. */
  slide?: string; boardOpen?: boolean; boardShapes?: number;
}
export interface ChatEvents extends SearchEvents { turn: (role: string) => void; text: (text: string) => void; si?: (text: string) => void; action?: (action: ActionDraft) => void }
/** Streams a reply. Returns which engine answered. */
export async function chat(ask: ChatAsk, on: ChatEvents, signal?: AbortSignal): Promise<'built-in' | 'model'> {
  const { roles, locale } = useSettings.getState();
  let engine: 'built-in' | 'model' = 'built-in';
  try {
    let failed = '';
    const textConfig = await aiFor('text', ask.mode === 'mentor' ? 'mentor' : 'chat');
    const searchConfig = await aiFor('search');
    // The server streams model answers and only executes web_search requests
    // chosen by the model. Different follow-up queries are allowed when sources
    // conflict; the browser never searches merely because a question was asked.
    await lines('/api/chat', { ...ask, points: ask.points.slice(0, 20), history: ask.history.slice(-12), roles: roles.map(({ id, name, trait }) => ({ id, name, trait })), ...learner(), ...textConfig, ...(searchConfig.ai ? { searchAi: searchConfig.ai } : {}) }, (line) => {
      if (line.type === 'turn') on.turn(String(line.role));
      if (line.type === 'text') on.text(String(line.text));
      if (line.type === 'si') on.si?.(String(line.text));
      if (line.type === 'action') on.action?.(line.action as ActionDraft);
      if (line.type === 'searching') on.searching?.(Boolean(line.searching));
      if (line.type === 'warning') on.warning?.(String(line.warning));
      if (line.type === 'sources') on.sources?.(line.sources as { title: string; url: string }[]);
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
    const found = await deepSearch(query, signal);
    if (found) return found;
  }
  return json('/api/search', { query, ...(await aiFor('search')) }, () => ({ sources: [], notes: '', via: '', skipped: true }), signal);
}
export interface PlanChatAsk {
  text: string; title: string; prompt: string; items: OutlineItem[]; history: { role: string; text: string }[]; made?: boolean;
  web?: string; asked?: string; signal?: AbortSignal;
  onSearching?: (searching: boolean) => void; onWarning?: (warning: string) => void; onSources?: (sources: { title: string; url: string }[]) => void;
  /** The server returns the notes and query after an explicit tool search. */
  onWeb?: (web: string, asked: string) => void;
}
/** The small chat next to a plan. Search is requested by the AI, never started here. */
export async function planChat(ask: PlanChatAsk): Promise<PlanChange> {
  const { signal, onSearching, onWarning, onSources, onWeb, ...input } = ask;
  const here = () => planWish(input.text, input.items, input.title, input.web, input.asked);
  let web = input.web ?? '';
  let asked = input.asked ?? '';
  if (noModel('text')) return here();
  const { locale, pace } = learner();
  const items = input.items.map(({ title, type, want, points }) => ({ title, type, want, points }));
  const textConfig = await aiFor('text', 'lessons');
  const searchConfig = await aiFor('search');
  let change: PlanChange | null = null;
  let failure = '';
  try {
    await lines('/api/plan-chat', { ...input, items, history: input.history.slice(-8), locale, pace, ...textConfig, ...(searchConfig.ai ? { searchAi: searchConfig.ai } : {}) }, (line) => {
      if (line.type === 'searching') onSearching?.(Boolean(line.searching));
      if (line.type === 'warning') onWarning?.(String(line.warning));
      if (line.type === 'sources') onSources?.(line.sources as { title: string; url: string }[]);
      if (line.type === 'done') {
        change = line.change as PlanChange;
        if (typeof line.web === 'string') web = line.web;
        if (typeof line.asked === 'string') asked = line.asked;
        onWeb?.(web, asked);
      }
      if (line.type === 'error') failure = String(line.message);
    }, signal);
    if (failure) throw new ApiError(failure);
    return change ?? here();
  } catch (error) {
    if (error instanceof Offline) return here();
    throw error;
  } finally {
    onSearching?.(false);
  }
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
/** Replace every generated picture placeholder with a real, attributed web image. */
export async function checkPicture(scene: Scene, _ask: PageAsk, signal?: AbortSignal): Promise<Scene> {
  const c = scene.content;
  if (c?.type !== 'slide') return scene;
  const pictures = c.elements.filter((e): e is Extract<SlideElement, { type: 'image' }> => e.type === 'image' && isDrawn(e.src));
  if (!pictures.length) return scene;
  // Look up all pictures, including microbiology and other subject-specific
  // pictures. Do not let the first successful lookup hide the others.
  const checked = await Promise.all(pictures.map(async (picture) => ({
    picture,
    found: await webImage(`${scene.title}: ${picture.alt}`.slice(0, 600), signal).catch(() => null),
  })));
  let elements = c.elements;
  let actions = scene.actions;
  for (const { picture, found } of checked) {
    if (found) {
      elements = elements.map((e): SlideElement => e.id === picture.id && e.type === 'image' ? { ...e, src: found.src, alt: found.alt, source: found.source } : e);
      continue;
    }
    // A failed web lookup must not turn into a new code-drawn subject picture.
    // Use a neutral placeholder and keep the rest of the slide intact.
    const s = Math.min(picture.w, picture.h) * 0.62;
    const icon: SlideElement = { id: picture.id, type: 'icon', name: iconFor(`${scene.title} ${picture.alt}`) ?? 'sparkles', tone: 'primary', plate: 'soft', x: picture.x + (picture.w - s) / 2, y: picture.y + (picture.h - s) / 2, w: s, h: s };
    elements = elements.map((e): SlideElement => e.id === picture.id && e.type === 'image' ? icon : e);
    actions = actions.filter((a) => !('elementId' in a) || a.elementId !== picture.id);
  }
  return { ...scene, content: { ...c, elements }, actions };
}
export async function makeImage(prompt: string): Promise<string> {
  const r = await json<{ dataUrl: string }>('/api/image', { prompt, ...(await aiFor('image')) }, () => null);
  return r.dataUrl;
}

export interface WebPicture extends Picture { source: { title: string; url: string }; via: string }
/** Find a real web picture and keep its source page with the image. */
export async function webImage(query: string, signal?: AbortSignal): Promise<WebPicture> {
  const r = await json<Omit<WebPicture, 'src' | 'alt'> & { src: string; alt: string }>('/api/web-image', { query: query.replace(/\s+/g, ' ').trim().slice(0, 300), ...(await aiFor('search')) }, () => null, signal);
  return { src: r.src, alt: r.alt, source: r.source, via: r.via };
}

export interface ExistingPaperQuery { subject: string; subjectName?: string; standard: Standard; grade?: number; term?: string; year?: number }
export type ExistingPaperInput = Omit<ExistingPaper, 'id' | 'source'>;
/** Search the fixed official Department catalog; results retain their own metadata. */
export async function officialPapers(query: ExistingPaperQuery, signal?: AbortSignal): Promise<ExistingPaper[]> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== '') params.set(key, String(value));
  const response = await fetch(`/api/existing-papers?${params}`, { signal });
  const body = await response.json().catch(() => null) as { papers?: ExistingPaper[]; error?: string } | null;
  if (!response.ok) throw new ApiError(body?.error || 'The official paper catalog could not be loaded.');
  return body?.papers ?? [];
}
/** Validate and normalize a link supplied by the student; provenance stays student-supplied. */
export async function addExistingPaper(input: ExistingPaperInput & { language?: TextbookLanguage }): Promise<ExistingPaper> {
  const r = await json<{ paper: ExistingPaper }>('/api/existing-papers', input, () => null);
  return r.paper;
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
export interface PartAsk { subject: string; subjectKind: string; standard: Standard; grade: number; exam?: string; term?: string; year?: number; language: 'en' | 'si' | 'ta'; part: string; kind: string; count: number; marks: number; options: 4 | 5; units: { title: string; text: string; weak?: boolean; wrong?: string[] }[]; used: string[] }
export const aiQuestions = async (ask: PartAsk, signal?: AbortSignal) => (await orNull<{ questions: PaperQuestion[] }>('/api/paper', { ...ask, ...(await aiFor('text', 'lessons')) }, signal))?.questions ?? null;
export interface MarkAsk { level: string; prompt: string; parts: (AnswerPart & { wrote: string })[]; images: Photo[] }
export const aiMark = async (ask: MarkAsk) => { const { locale, pace } = learner(); return orNull<PaperMark>('/api/mark', { ...ask, locale, pace, ...(await aiFor('text', 'mentor')) }); };
/** True when an AI may answer. The student's own key or one on the server. */
export const mayAsk = () => !noModel('text');
