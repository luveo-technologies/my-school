/** Classroom answers made from the lesson notes when no AI model is connected. */
import type { Scene, TopicId, Turn } from '@/types';
import { formulaById } from '@/lib/content/formulas';
import { findTerm, TERM_PATTERN } from '@/lib/content/glossary';
import { guessTopic, TOPICS, topicOfQuestion } from '@/lib/content/topics';
import { findStatements } from '@/lib/math-verify';
import { hintsForQuestion } from './start-kit';

export interface ReplyContext {
  text: string;
  topic: TopicId;
  title: string;
  points: string[];
  turn: number;
}
export const contextOf = (scene: Scene | undefined) => ({ topic: scene?.topic ?? ('other' as TopicId), title: scene?.title ?? '', points: scene?.points ?? [] });

export function builtInReply({ text, topic, title, points, turn }: ReplyContext): Turn[] {
  const said = guessTopic(text);
  const about = said !== 'other' ? said : topic;
  const notes = about === 'other' ? null : TOPICS[about];

  if (findStatements(text).some((s) => /[a-z]/i.test(s.source))) {
    const hints = hintsForQuestion(text, topicOfQuestion(text));
    if (hints)
      return [
        { role: 'teacher', text: `Good, let us look at it together. ${hints[0]} ${hints[1]}` },
        { role: 'notes', text: `${hints[2]} Try the rest and tell us what you get.` },
      ];
  }
  const word = text.match(TERM_PATTERN)?.[0];
  if (/\bwhat (is|does|are)\b|\bmean(s|ing)?\b|තේරුම/i.test(text) && word) {
    const term = findTerm(word)!;
    return [{ role: 'teacher', text: `${term.en}: ${term.meaning} For example, ${term.example}.`, si: `${term.si}: ${term.meaningSi}` }];
  }
  if (!notes)
    return [
      { role: 'teacher', text: points.length ? `On this page, the main point is this: ${points[0]}` : title ? `We are on “${title}”. Which part is not clear?` : 'I have no notes on that yet. Try a shorter question, or choose a lesson or a file about it.' },
      ...(title ? [{ role: 'curious', text: 'Can you say which word or line was hard? Then we can slow down there.' }] : []),
    ];
  if (/sinhala|සිංහල|තේරෙ/i.test(text)) return [{ role: 'assistant', text: notes.idea.si, si: notes.idea.si }, { role: 'assistant', text: notes.why.si, si: notes.why.si }];
  if (/\bwhy\b|ඇයි|reason/i.test(text)) return [{ role: 'teacher', text: notes.why.en, si: notes.why.si }, { role: 'thinker', text: notes.trap.test.en, si: notes.trap.test.si }];
  if (/example|show me|උදාහරණ/i.test(text)) {
    const f = formulaById(notes.formulaIds[0])!;
    return [{ role: 'teacher', text: `Here is one: $${f.example.question}$. ${f.example.working.map((w) => `$${w}$`).join(' then ')}.` }];
  }
  if (/mistake|wrong|error|වැරදි/i.test(text)) return [{ role: 'joker', text: notes.trap.student.en, si: notes.trap.student.si }, { role: 'thinker', text: notes.trap.test.en, si: notes.trap.test.si }, { role: 'teacher', text: notes.trap.rule.en, si: notes.trap.rule.si }];
  if (/real|life|use|when/i.test(text)) return [{ role: 'teacher', text: notes.real.en, si: notes.real.si }];
  const spins: Turn[][] = [
    [{ role: 'teacher', text: notes.idea.en, si: notes.idea.si }, { role: 'curious', text: 'So what should I look at first when I see a question like this?' }, { role: 'teacher', text: notes.trap.rule.en, si: notes.trap.rule.si }],
    [{ role: 'assistant', text: `In short: ${notes.trap.rule.en}`, si: notes.trap.rule.si }, { role: 'notes', text: notes.real.en, si: notes.real.si }],
  ];
  return spins[turn % spins.length];
}
