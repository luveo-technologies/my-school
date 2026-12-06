import { z } from 'zod';
import { fail, readBody } from '@/lib/ai/guard';
import { student, teacherVoice } from '@/lib/ai/prompts';
import { askJson, overrideSchema, textModel } from '@/lib/ai/providers';
import { imageSchema, localeSchema, paceSchema, workAnswer } from '@/lib/ai/schemas';

const input = z.object({
  project: z.string().max(200), brief: z.string().max(1000).default(''), task: z.string().max(1000), looksFor: z.array(z.string().max(300)).max(8), text: z.string().max(12_000).default(''), images: z.array(imageSchema).max(3).default([]),
  locale: localeSchema, pace: paceSchema, ai: overrideSchema, model: z.string().optional(),
});
/** Looks at what a student made for a level: a photo, a text or both. */
export async function POST(request: Request) {
  const body = await readBody(request, input, 12);
  if ('error' in body) return body.error;
  const { ai, model, ...ask } = body.data;
  const config = textModel(ai, model);
  if (!config) return Response.json({ error: 'No AI model is connected, so you check your own work with the list.' }, { status: 409 });
  try {
    const answer = await askJson(config, workAnswer, {
      system: teacherVoice(ask.locale, ask.pace), signal: request.signal, images: ask.images,
      prompt: `A student works on the project “${ask.project}”. ${ask.brief}\nThe task: ${ask.task}\nA good answer has:\n${ask.looksFor.map((l) => `- ${l}`).join('\n')}\n${ask.images.length ? 'The student’s work is in the picture.' : ''}${ask.text ? `The student wrote:\n${student(ask.text)}` : ''}\n\nCheck it fairly, as work of a 14-year-old. Look only at what is really there, and never invent something you cannot see. "ok" is true when most of the list is there and nothing important is false. "ok" is false when the picture or the text has nothing to do with the task, when it is empty, or when the main thing is missing. "good" says what is there, 1 to 3 short sentences about this work. "fix" says what is missing or wrong and what to do next, 0 to 3 short sentences; never do the work for them. "say" is one kind sentence to the student. Reply as JSON: {"ok":true,"good":[""],"fix":[""],"say":""}`,
    });
    return Response.json(answer);
  } catch (error) {
    return fail(error);
  }
}
