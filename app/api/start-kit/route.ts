import { z } from 'zod';
import type { Envelope, StartKitResult } from '@/types';
import { message, readBody } from '@/lib/ai/guard';
import { student, teacherVoice, tierNotes } from '@/lib/ai/prompts';
import { askJson, overrideSchema, textModel } from '@/lib/ai/providers';
import { localeSchema, paceSchema, startKitAnswer, tierSchema, weakSchema } from '@/lib/ai/schemas';
import { topicOfQuestion } from '@/lib/content/topics';
import { builtInStartKit } from '@/lib/tutor/start-kit';

const input = z.object({ question: z.string().min(3).max(3000), locale: localeSchema, pace: paceSchema, tier: tierSchema, weak: weakSchema, ai: overrideSchema, model: z.string().optional() });

export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  const { question, locale, pace, tier, weak, ai, model } = body.data;
  const config = textModel(ai, model);
  let warning = '';
  if (config) {
    try {
      const data = await askJson(config, startKitAnswer, {
        system: `${teacherVoice(locale, pace)}\n${tierNotes(tier, topicOfQuestion(question), weak)}`,
        prompt: `Help a student who does not know how to START this question. Do not solve it for them.\n${student(question)}\n\n"restatePrompt" asks them to say the question in their own words. "chips" splits the question text into pieces marked given, asked or context. "methods" has 3 short choices, exactly one correct, each with a one-sentence why. "firstStepHint" is one line. "hints" has 4 items: a nudge, the idea, the first step, then the full solution. Never put the answer in hints 1 to 3. Reply as JSON: {"restatePrompt","chips":[{"text","role"}],"topic","methods":[{"text","correct","why"}],"firstStepHint","hints":["","","",""]}`,
      });
      return Response.json({ engine: 'model', data, verification: { status: 'unchecked', detail: 'This gives a starting point, not an answer.' } } satisfies Envelope<StartKitResult>);
    } catch (error) {
      warning = message(error);
    }
  }
  return Response.json({ ...builtInStartKit(question), warning });
}
