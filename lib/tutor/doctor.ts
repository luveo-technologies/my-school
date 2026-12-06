import type { DoctorResult, Envelope, TutorTier } from '@/types';
import { TOPIC_NAMES } from '@/lib/config';
import { topicOfQuestion } from '@/lib/content/topics';
import { diagnose } from '@/lib/math/diagnose';
import { makeProblem } from '@/lib/math/generators';
import { verifyAnswer } from '@/lib/math-verify';

export interface DoctorInput {
  question: string;
  working: string[];
  tier: TutorTier;
  /** How often this student slipped on each topic. Only used in T2. */
  weak: Record<string, number>;
  seed: number;
}

const sentences = (text: string) => text.split(/(?<=[.?!])\s+/);

/** Marks the working line by line without AI. Null means the maths could not be read. */
export function builtInDoctor(input: DoctorInput): Envelope<DoctorResult> | null {
  const d = diagnose(input.question, input.working);
  if (!d) return null;
  const topic = topicOfQuestion(input.question || input.working[0]);
  const similar = makeProblem(topic, input.seed);
  const parts = sentences(d.explanation);
  if (d.firstErrorStep && input.tier !== 'T0' && topic !== 'other') {
    if (input.tier === 'T2' && (input.weak[topic] ?? 0) > 1) parts.push(`You have slipped on ${TOPIC_NAMES[topic].en.toLowerCase()} ${input.weak[topic]} times, so practise this one next.`);
    else if (d.quickTest) parts.push(d.quickTest);
  }
  const last = input.working[input.working.length - 1];
  const finalLine = d.fix ? d.fix.split('\n').at(-1)!.replace(/\$/g, '').replace(/^=\s*/, '') : last.split('=').length > 1 && !/[a-z]\s*=/.test(last) ? last.slice(last.lastIndexOf('=') + 1) : last;
  return {
    engine: 'built-in',
    verification: verifyAnswer(input.question, finalLine),
    data: {
      question: input.question,
      steps: d.steps,
      firstErrorStep: d.firstErrorStep,
      errorType: d.errorType,
      explanation: parts.slice(0, 4).join(' '),
      explanationSi: d.explanationSi,
      fix: d.fix,
      topic,
      similarQuestion: { text: similar.text, answer: similar.answer, steps: similar.steps.map((s) => (s.tex ? `${s.text} $${s.tex}$` : s.text)) },
    },
  };
}
