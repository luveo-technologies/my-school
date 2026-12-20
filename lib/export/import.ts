'use client';
/** Opens .myschool.json files, and reads slides and quizzes from .maic.json files. */
import { z } from 'zod';
import type { Action, Course, QuizQuestion, Scene, SlideElement } from '@/types';
import { DEFAULT_ROLES } from '@/lib/config';
import { guessTopic } from '@/lib/content/topics';
import { newId } from '@/lib/storage/db';

const id = z.string().max(160);
const text = z.string().max(60_000);
const checks = z.array(z.object({ id, label: text, test: text })).max(20);
const three = z.tuple([text, text, text]);
const codePage = z.looseObject({ type: z.literal('code'), goal: text, page: text, starter: text, solution: text, checks, hints: three });
const projectPage = z.looseObject({ type: z.literal('pbl'), templateId: id, brief: text, project: z.looseObject({ id, title: text, brief: text, minutes: z.number(), questions: z.array(text), plan: z.array(text), checks, hints: z.record(z.string(), three), files: z.array(z.object({ name: id, content: text })).max(12) }).optional() });
const own = z.object({
  format: z.literal('my-school-course'),
  course: z.looseObject({
    id, title: z.string().max(300), topic: z.string(), roles: z.array(z.looseObject({ id, name: z.string() })).min(1),
    sources: z.array(z.object({ title: z.string().max(300), url: z.string().regex(/^https?:\/\//) })).max(12).optional().catch(undefined),
    scenes: z.array(z.looseObject({ id, title: z.string(), points: z.array(z.string()), status: z.string(), actions: z.array(z.looseObject({ id, type: z.string() })), content: z.union([z.looseObject({ type: z.enum(['slide', 'quiz', 'interactive']) }), codePage, projectPage]).optional() })).min(1).max(200),
  }),
});
type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose => (v && typeof v === 'object' ? (v as Loose) : {});
const list = (v: unknown): Loose[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const bare = (html: string) => new DOMParser().parseFromString(html.replace(/<br\s*\/?>|<\/(p|li|div)>/gi, '\n'), 'text/html').body.textContent?.replace(/\n{2,}/g, '\n').trim() ?? '';
const safeSrc = (src: string) => (/^(https:|data:(image|video|audio)\/)/.test(src) ? src : '');

function foreignElement(e: Loose): SlideElement | null {
  const base = { id: str(e.id) || newId('e'), x: num(e.left), y: num(e.top), w: Math.max(20, num(e.width, 300)), h: Math.max(16, num(e.height, 60)) };
  const size = Number(str(e.content).match(/font-size:\s*(\d+)/)?.[1] ?? 24);
  if (e.type === 'text') return { ...base, type: 'text', text: bare(str(e.content)), size, weight: /bold|<strong|<b>/.test(str(e.content)) ? 600 : 400 };
  if (e.type === 'shape') { const text = bare(str(obj(e.text).content)); return text ? { ...base, type: 'text', text, size: 22, align: 'center' } : { ...base, type: 'shape', shape: 'rect', tone: 'primary', filled: true }; }
  if (e.type === 'image' && safeSrc(str(e.src))) return { ...base, type: 'image', src: safeSrc(str(e.src)), alt: '' };
  if (e.type === 'latex') return { ...base, type: 'formula', tex: str(e.latex), size: 30 };
  if (e.type === 'code') return { ...base, type: 'code', lang: 'js', code: list(e.lines).map((l) => str(l.content)).join('\n') || str(e.content) };
  if ((e.type === 'video' || e.type === 'audio') && safeSrc(str(e.src))) return { ...base, type: e.type, src: safeSrc(str(e.src)), title: str(e.type) };
  if (e.type === 'table' && Array.isArray(e.data)) return { ...base, type: 'table', rows: (e.data as unknown[]).map((r) => list(r).map((c) => bare(str(c.text)))) };
  return null;
}
function foreignScene(s: Loose, topic: Course['topic']): Scene {
  const content = obj(s.content);
  const base = { id: str(s.id) || newId('s'), title: str(s.title) || 'Page', points: [], status: 'ready' as const, topic };
  const actions = list(s.actions).flatMap((a): Action[] => {
    const aid = str(a.id) || newId('a');
    if (a.type === 'speech' && str(a.text)) return [{ id: aid, type: 'SPEAK', role: 'teacher', text: str(a.text) }];
    if (a.type === 'spotlight') return [{ id: aid, type: 'SPOTLIGHT', elementId: str(a.elementId) }];
    if (a.type === 'laser') return [{ id: aid, type: 'LASER_POINT', elementId: str(a.elementId) }];
    return [];
  });
  if (s.type === 'quiz') {
    const questions = list(content.questions).map((q): QuizQuestion => {
      const kind = q.type === 'multiple' ? 'multiple' : q.type === 'single' ? 'single' : 'short';
      const analysis = str(q.analysis) || 'No explanation came with this question.';
      return { id: str(q.id) || newId('q'), kind, topic, prompt: str(q.question), points: num(q.points, 1), explanation: analysis, hints: ['Read the question once more.', 'What is it asking you to find?', 'Write down what you know first.', analysis], ...(kind === 'short' ? { answer: str(q.commentPrompt) || analysis, answerMode: 'text' as const } : { options: list(q.options).map((o) => ({ id: str(o.value), text: str(o.label) })), correct: (Array.isArray(q.answer) ? q.answer : [q.answer]).map(String) }) };
    });
    return { ...base, actions, content: { type: 'quiz', questions } };
  }
  if (s.type === 'interactive' && str(content.html)) return { ...base, actions, content: { type: 'interactive', kind: 'custom', html: str(content.html), challenge: base.title, tip: 'Change one thing at a time and watch what happens.' } };
  const canvas = obj(content.canvas);
  const scale = 1000 / num(canvas.viewportSize, 1000);
  const elements = list(canvas.elements).map(foreignElement).filter((e) => !!e).map((e) => ({ ...e, x: e.x * scale, y: e.y * scale, w: e.w * scale, h: e.h * scale, ...('size' in e ? { size: e.size * scale } : {}) }) as SlideElement);
  return { ...base, actions, content: { type: 'slide', background: 'paper', elements: elements.length ? elements : [{ id: 'title', type: 'text', x: 56, y: 200, w: 888, h: 90, text: base.title, size: 40, weight: 600, align: 'center' }] } };
}
export async function importCourse(file: File): Promise<Course> {
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new Error('That file is not a lesson file.');
  }
  const now = Date.now();
  const mine = own.safeParse(raw);
  if (mine.success) return { ...(mine.data.course as unknown as Course), id: newId('c'), folderId: null, cover: undefined, source: 'imported', createdAt: now, updatedAt: now };
  const top = obj(raw);
  const scenes = list(top.scenes);
  if (!scenes.length || !scenes.some((s) => s.content)) throw new Error('My School could not find lesson pages in that file.');
  const title = str(obj(top.stage).name) || str(obj(top.stage).title) || file.name.replace(/\..*$/, '');
  const topic = guessTopic(title);
  return { id: newId('c'), title, prompt: title, topic, locale: 'en', pace: 'standard', roles: DEFAULT_ROLES, scenes: scenes.sort((a, b) => num(a.order) - num(b.order)).map((s) => foreignScene(s, topic)), folderId: null, source: 'imported', engine: 'model', createdAt: now, updatedAt: now };
}
