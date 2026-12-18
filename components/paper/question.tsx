'use client';
/** Small things that the exam, the marked paper and the printed paper share. */
import type { Paper, PaperPart, PaperQuestion } from '@/types';
import { Rich } from '@/components/maths/math-text';

/** Numbers run through each paper, as in a real exam. */
export function numbered(paper: Paper): { part: PaperPart; q: PaperQuestion; no: number }[] {
  const no = { 1: 0, 2: 0 };
  return paper.parts.flatMap((part) => part.questions.map((q) => ({ part, q, no: ++no[part.paper] })));
}
/** Printed exams number the choices. */
export const choice = (i: number) => `(${i + 1})`;
export const Words = ({ text, className }: { text: string; className?: string }) => <span className={`bidi whitespace-pre-line ${className ?? ''}`}><Rich text={text} plain /></span>;
