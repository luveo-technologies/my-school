/**
 * The form of a paper: its parts, how many questions, marks and minutes.
 * The O/L and A/L forms follow the marking schemes and the paper structures that the Department of Examinations has published.
 */
import type { Paper, PaperFormat, PaperPart, PaperQuestion, PaperSize, PaperSitting, PaperWish, Standard } from '@/types';
import { isLanguage, isMaths } from '@/lib/quests/subjects';

export const STANDARDS: Record<Standard, { name: string; note: string }> = {
  term: { name: 'School test', note: 'Like a term test in your grade' },
  ol: { name: 'O/L', note: 'G.C.E. Ordinary Level' },
  al: { name: 'A/L', note: 'G.C.E. Advanced Level' },
  other: { name: 'Another exam', note: 'You type its name' },
};
/** "Grade 9", "O/L" or the name of the student's own exam. */
export const levelName = (s: { standard: Standard; grade: number; exam?: string }, t: (text: string, vars?: Record<string, string | number>) => string) => (s.standard === 'ol' || s.standard === 'al' ? t(STANDARDS[s.standard].name) : (s.standard === 'other' && s.exam) || t('Grade {n}', { n: s.grade }));
export const FORMATS: Record<PaperFormat, { name: string; note: string }> = {
  mcq: { name: 'MCQ', note: 'Multiple choice only' },
  essay: { name: 'Essay', note: 'Structured and essay questions' },
  both: { name: 'Both', note: 'Like the whole exam' },
};
export const SIZES: Record<PaperSize, { name: string; share: number }> = { short: { name: 'Short', share: 0.25 }, half: { name: 'Half', share: 0.5 }, full: { name: 'Full exam', share: 1 } };

type Row = [paper: 1 | 2, name: string, kind: PaperPart['kind'], count: number, answer: number, marks: number, weight?: number];
interface Form { minutes: [number, number]; rows: Row[]; options?: 4 | 5; /** False when the real form of this subject was not looked up. */ sure: boolean }

function formOf({ standard, kind }: Pick<PaperWish, 'standard' | 'kind'>): Form {
  if (standard === 'ol') {
    if (isMaths(kind)) return { sure: true, minutes: [120, 180], rows: [[1, 'Part A', 'short', 25, 25, 2], [1, 'Part B', 'structured', 5, 5, 10], [2, 'Part A', 'structured', 6, 5, 10], [2, 'Part B', 'structured', 6, 5, 10]] };
    if (kind === 'science') return { sure: true, minutes: [60, 180], rows: [[1, '', 'mcq', 40, 40, 2], [2, 'Part A', 'structured', 4, 4, 15], [2, 'Part B', 'essay', 5, 3, 20]] };
    if (kind === 'history') return { sure: true, minutes: [60, 180], rows: [[1, '', 'mcq', 40, 40, 2], [2, 'Part I', 'short', 15, 15, 2], [2, 'Part II', 'essay', 4, 4, 18], [2, 'Part III', 'essay', 2, 1, 18]] };
    if (kind === 'ict') return { sure: true, minutes: [60, 120], rows: [[1, '', 'mcq', 40, 40, 1], [2, 'Question 1', 'structured', 1, 1, 20], [2, 'Questions 2 to 7', 'essay', 6, 4, 10]] };
    return { sure: false, minutes: [60, 180], rows: [[1, '', 'mcq', 40, 40, 2], [2, 'Part A', 'structured', 4, 4, 15], [2, 'Part B', 'essay', 5, 3, 20]] };
  }
  if (standard === 'al') {
    if (isMaths(kind)) return { sure: true, minutes: [190, 190], rows: [[1, 'Part A', 'structured', 10, 10, 25, 0.05], [1, 'Part B', 'essay', 7, 5, 150, 0.05], [2, 'Part A', 'structured', 10, 10, 25, 0.05], [2, 'Part B', 'essay', 7, 5, 150, 0.05]] };
    if (kind === 'chemistry') return { sure: true, options: 5, minutes: [120, 190], rows: [[1, '', 'mcq', 50, 50, 1], [2, 'Part A', 'structured', 4, 4, 100, 0.05], [2, 'Part B', 'essay', 3, 2, 150, 0.05], [2, 'Part C', 'essay', 3, 2, 150, 0.05]] };
    return { sure: ['physics', 'biology', 'agriculture'].includes(kind), options: 5, minutes: [120, 190], rows: [[1, '', 'mcq', 50, 50, 1], [2, 'Part A', 'structured', 4, 4, 100, 0.05], [2, 'Part B', 'essay', 6, 4, 150, 0.05]] };
  }
  if (isMaths(kind)) return { sure: true, minutes: [40, 80], rows: [[1, '', 'short', 20, 20, 2], [2, '', 'structured', 6, 6, 10]] };
  return { sure: true, minutes: [30, 75], rows: [[1, '', 'mcq', 20, 20, 2], [2, 'Part A', 'structured', 3, 3, 12], [2, 'Part B', 'essay', 3, 2, 12]] };
}
const ROMAN = ['Paper I', 'Paper II'] as const;
export const paperName = (p: Pick<PaperPart, 'paper' | 'name'>, t: (text: string) => string = (x) => x) => [ROMAN[p.paper - 1], p.name].filter(Boolean).map((x) => t(x)).join(', ');
const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);
export const maxOf = (p: Pick<PaperPart, 'answer' | 'marks'>) => p.answer * p.marks;

export interface Blueprint { parts: PaperPart[]; minutes: [number, number]; notes: string[] }
/** The empty paper: every part with the number of questions it needs. */
export function blueprint(wish: Pick<PaperWish, 'standard' | 'kind' | 'format' | 'size'>): Blueprint {
  const form = formOf(wish);
  const notes: string[] = [];
  const share = SIZES[wish.size].share;
  let rows = form.rows;
  const [mcq, written] = [rows.filter((r) => r[2] === 'mcq'), rows.filter((r) => r[2] !== 'mcq')];
  if (wish.format === 'mcq') {
    if (!mcq.length && wish.standard !== 'term' && wish.standard !== 'other') notes.push('The real exam in this subject has no multiple-choice part. This paper is for practice.');
    rows = mcq.length ? mcq : [[1, '', 'mcq', wish.standard === 'al' ? 50 : wish.standard === 'ol' ? 40 : 20, wish.standard === 'al' ? 50 : wish.standard === 'ol' ? 40 : 20, wish.standard === 'al' ? 1 : 2]];
  } else if (wish.format === 'essay') rows = written;
  else if (!mcq.length && wish.standard !== 'term' && wish.standard !== 'other') notes.push('The real exam in this subject has no multiple-choice part, so this paper has none.');
  if (!form.sure) notes.push(isLanguage(wish.kind) ? 'The real exam in this subject also tests reading and writing in its own form. This paper is only close to it.' : 'This paper has the usual form of the exam. The real paper in this subject can have other parts.');
  if (wish.kind === 'history' && wish.standard === 'ol' && wish.format !== 'mcq') notes.push('The real paper also has questions on a map. Practise those with your map book.');
  const parts = rows.map(([paper, name, kind, count, answer, marks, weight], i): PaperPart => {
    const n = Math.max(kind === 'mcq' ? 5 : kind === 'short' ? 4 : 1, Math.round(count * share));
    const must = count === answer ? n : Math.min(n, Math.max(1, Math.round(answer * share)));
    return { id: `p${i}`, paper, name, kind, count: count === answer ? n : Math.max(n, must + (share < 1 ? 1 : 0)), answer: must, marks, options: form.options ?? 4, weight: weight ?? 1, questions: [] };
  });
  // Time goes with the marks, so a shorter paper has the same speed as the real one.
  const all = (paper: number) => form.rows.filter((r) => r[0] === paper).reduce((n, r) => n + r[4] * r[5], 0);
  const minutes = ([1, 2] as const).map((paper, i) => {
    const mine = parts.filter((p) => p.paper === paper);
    if (!mine.length) return 0;
    const now = mine.reduce((n, p) => n + maxOf(p), 0);
    // Multiple choice that the real exam does not have: a minute and a half each, and two in A/L.
    if (mine[0].kind === 'mcq' && !form.rows.some((r) => r[2] === 'mcq')) return round5(mine[0].answer * (wish.standard === 'al' ? 2 : 1.5));
    return round5(all(paper) ? (form.minutes[i] * now) / all(paper) : mine[0].answer * 1.5);
  }) as [number, number];
  return { parts, minutes, notes };
}

/* ---------- Marks and grades ---------- */
/** In a part with a choice, the best answers count. */
export function resultOf(paper: Pick<Paper, 'parts'>, marks: PaperSitting['marks']): { percent: number; got: number; max: number; parts: { id: string; got: number; max: number }[] } {
  const parts = paper.parts.map((p) => {
    const best = p.questions.map((q) => marks[q.id]?.got ?? 0).sort((a, b) => b - a).slice(0, p.answer);
    return { id: p.id, got: best.reduce((a, b) => a + b, 0), max: maxOf(p), weight: p.weight };
  });
  const sum = (key: 'got' | 'max') => parts.reduce((n, p) => n + p[key] * p.weight, 0);
  return { percent: sum('max') ? Math.round((sum('got') / sum('max')) * 100) : 0, got: Math.round(sum('got') * 10) / 10, max: Math.round(sum('max') * 10) / 10, parts: parts.map(({ id, got, max }) => ({ id, got, max })) };
}
export type Grade = 'A' | 'B' | 'C' | 'S' | 'W' | 'F';
/** A guide only: real A/L grades also depend on how everyone else did. */
export const gradeOf = (percent: number, standard: Standard): Grade => (percent >= 75 ? 'A' : percent >= 65 ? 'B' : percent >= 50 ? 'C' : percent >= 35 ? 'S' : standard === 'al' ? 'F' : 'W');

export const marksOf = (q: PaperQuestion, part: Pick<PaperPart, 'marks'>) => (q.kind === 'mcq' ? part.marks : q.parts.reduce((n, p) => n + p.marks, 0));
export interface Share { key: string; got: number; max: number }
/** How much of each topic and of each kind of thinking was right. Questions the student was free to leave out are not counted. */
/** Has the student answered this question, in the boxes, on the last line or with a photo? */
export const tried = (q: PaperQuestion, s: Pick<PaperSitting, 'picks' | 'texts' | 'photos'>): boolean => (q.kind === 'mcq' ? q.id in s.picks : q.parts.some((p) => !!s.texts[p.id]?.trim() || !!s.texts[`${p.id}=`]?.trim()) || !!s.photos[q.id]?.length);
export function insight(paper: Pick<Paper, 'parts'>, sitting: Pick<PaperSitting, 'marks' | 'picks' | 'texts' | 'photos'>): { topics: Share[]; skills: Share[] } {
  const by = { topics: new Map<string, Share>(), skills: new Map<string, Share>() };
  for (const part of paper.parts) for (const q of part.questions) {
    if (part.answer < part.questions.length && !tried(q, sitting)) continue;
    // An answer that nobody has marked yet says nothing about the student.
    if (!sitting.marks[q.id] && tried(q, sitting)) continue;
    const max = marksOf(q, part);
    const got = sitting.marks[q.id]?.got ?? 0;
    for (const [map, key] of [[by.topics, q.topic], [by.skills, q.skill]] as const) {
      const row = map.get(key) ?? { key, got: 0, max: 0 };
      // Every question counts the same, or one long essay would hide twenty small ones.
      row.got += got / max; row.max += 1;
      map.set(key, row);
    }
  }
  const list = (m: Map<string, Share>) => [...m.values()].sort((a, b) => a.got / a.max - b.got / b.max);
  return { topics: list(by.topics), skills: list(by.skills) };
}
export const SKILLS: Record<PaperQuestion['skill'], { name: string; note: string }> = {
  know: { name: 'Remember', note: 'Facts, words and names' },
  understand: { name: 'Understand', note: 'Say it in your own words' },
  apply: { name: 'Use', note: 'Solve a problem with it' },
  think: { name: 'Think further', note: 'Compare, explain why, decide' },
};
