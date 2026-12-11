import type { AnswerMode, TopicId } from '@/types';
import { plainText } from './plain';

/** The least a question needs before a student can answer it on screen. */
export interface Askable {
  id: string;
  topic: TopicId;
  text: string;
  mode: AnswerMode;
  statement: string;
  answer: string;
  hints: string[] | null;
  steps: string[];
  explanationSi?: string;
}
export function modeOf(answer: string): AnswerMode {
  const plain = plainText(answer);
  if (/[<>≤≥]/.test(plain)) return 'inequality';
  if ((plain.match(/[a-z]\s*=/gi) ?? []).length >= 2) return 'pair';
  if (/[a-z]/i.test(plain.replace(/^\s*[a-z]\s*=/i, '').replace(/\b(rs|cm|km|m|kg|years?|marks?)\b\.?/gi, ''))) return /[0-9+\-*/^]/.test(plain) ? 'expression' : 'text';
  return 'value';
}
