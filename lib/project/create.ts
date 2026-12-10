'use client';
/** Makes a new project from one of the student's lessons, or from an idea they type. Every project is a path of levels. */
import type { Course, OutlineItem, ProjectPlan } from '@/types';
import { makePage } from '@/lib/api';
import { materialOf, questPlan } from '@/lib/content/make';
import { startProject } from '@/lib/content/projects';
import { guessTopic } from '@/lib/content/topics';
import { newId } from '@/lib/storage/db';
import { cleanTitle, projectTitle } from '@/lib/tutor/outline';

const someSeed = () => Math.floor(Math.random() * 1e6);
/** The levels for one lesson, made on this device. */
export const planFromLesson = (lesson: Course, quest?: OutlineItem['quest']): ProjectPlan => questPlan({ title: cleanTitle(lesson.title), topic: lesson.topic, material: materialOf(lesson), seed: lesson.createdAt % 1e6 }, quest);

export interface ProjectWish {
  lesson?: Course;
  /** What the student typed. With a lesson it may be empty. */
  idea: string;
  quest?: OutlineItem['quest'];
  ai: boolean;
}
/** Gives the id of the new project, and a warning when the AI did not make it. */
export async function createProject({ lesson, idea, quest, ai }: ProjectWish, signal?: AbortSignal, onPeek?: (text: string) => void): Promise<{ id: string; warning?: string }> {
  const from = lesson && { id: lesson.id, title: lesson.title };
  let warning: string | undefined;
  if (ai) {
    const item: OutlineItem = { id: newId('x'), title: '', type: 'pbl', points: idea.trim() ? [idea.trim().slice(0, 600)] : [], ...(quest ? { quest } : {}) };
    const page = await makePage({ item, topic: lesson?.topic ?? guessTopic(idea), courseTitle: lesson?.title ?? 'A project the student chose', pace: lesson?.pace ?? 'standard', seed: someSeed(), material: lesson ? materialOf(lesson) : '', earlier: lesson?.scenes.map((s) => s.title).slice(0, 40) ?? [], fresh: true }, signal, onPeek);
    signal?.throwIfAborted();
    const made = page.scene.content;
    if (page.engine === 'model' && made?.type === 'pbl' && made.project) return { id: await startProject(made.project, { brief: made.brief, lesson: from }) };
    warning = page.warning || 'The AI did not answer, so the app made the levels itself.';
  }
  const plan = lesson ? planFromLesson(lesson, quest) : questPlan({ title: projectTitle(idea), topic: guessTopic(idea), material: '', seed: someSeed() }, quest);
  return { id: await startProject(plan, { lesson: from }), warning };
}
