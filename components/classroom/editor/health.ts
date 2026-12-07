import type { Course } from '@/types';
import type { Vars } from '@/lib/i18n';
import { verifyAnswer } from '@/lib/math-verify';

export interface Finding { page: number; text: string; vars?: Vars }
/** Things that would confuse a student: broken links between parts, missing answers, text off the page. */
export function checkCourse(c: Course): Finding[] {
  const out: Finding[] = [];
  c.scenes.forEach((s, page) => {
    const add = (text: string, vars?: Vars) => out.push({ page, text, vars });
    if (!s.content) return add(s.status === 'failed' ? 'This page was not made. Open it and try again.' : 'This page is still being made.');
    if (!s.title.trim()) add('The page has no title.');
    const ids = new Set(s.content.type === 'slide' ? s.content.elements.map((e) => e.id) : []);
    if (s.content.type === 'slide') {
      if (!s.content.elements.length) add('The slide is empty.');
      for (const e of s.content.elements) {
        if (e.x < -5 || e.y < -5 || e.x + e.w > 1005 || e.y + e.h > 568) add('Something goes past the edge of the slide.');
        if (e.type === 'image' && !e.alt.trim()) add('A picture has no description for students who cannot see it.');
        if (e.type === 'text' && e.size < 16) add('Some text is smaller than size 16.');
        if (e.type === 'text' && !e.text.trim()) add('A text box is empty.');
        if (e.type === 'card' && !e.title && !e.text && !e.big && !e.icon) continue;
        if (e.type === 'card' && e.h < 44) add('A card is too low for its words.');
      }
    }
    for (const a of s.actions) {
      if ((a.type === 'SPOTLIGHT' || a.type === 'LASER_POINT' || a.type === 'PLAY_VIDEO') && !ids.has(a.elementId)) add('A pointer step points at something that was removed.');
      if (a.type === 'SPEAK' && !a.text.trim()) add('A speaking step has no words.');
      if (a.type === 'SPEAK' && !c.roles.some((r) => r.id === a.role)) add('Someone who is not in the class is speaking.');
    }
    if (s.content.type === 'quiz') {
      if (!s.content.questions.length) add('The quiz has no questions.');
      s.content.questions.forEach((q, i) => {
        if (!q.prompt.trim()) add('Question {n} is empty.', { n: i + 1 });
        if (q.kind !== 'short' && q.options?.some((o) => !o.text.trim())) add('Question {n} has an empty choice.', { n: i + 1 });
        if (q.kind !== 'short' && !q.correct?.length) add('Question {n} has no right answer marked.', { n: i + 1 });
        if (q.kind === 'short' && !q.answer?.trim()) add('Question {n} has no answer.', { n: i + 1 });
        if (q.statement && q.answer && verifyAnswer(q.statement, q.answer).status === 'check') add('The app gets a different answer for question {n}.', { n: i + 1 });
      });
    }
  });
  return out;
}
