import type { Problem, TopicId } from '@/types';
import { makeProblem } from '@/lib/math/generators';
import type { Askable } from '@/lib/math/as-problem';

export const stepText = (s: { text: string; tex?: string }) => (s.tex ? `${s.text} $${s.tex}$` : s.text);
export const askable = (p: Problem): Askable => ({ id: p.id, topic: p.topic, text: p.text, mode: p.mode, statement: p.statement, answer: p.answer, hints: p.hints, steps: p.steps.map(stepText), explanationSi: p.explanationSi });
export const practice = (topic: TopicId, seed: number, kind?: number) => askable(makeProblem(topic, seed, kind));
/** Picks a worked story of the same shape as the student's own question. */
export const storyKind = (text: string): number => (/perimeter|rectang|wide|width|length/i.test(text) ? 1 : /older|younger|\bages?\b|years old/i.test(text) ? 3 : /every|per |for each|hire|fixed|to start/i.test(text) ? 2 : 0);
