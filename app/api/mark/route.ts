import { z } from 'zod';
import { fail, readBody } from '@/lib/ai/guard';
import { student, teacherVoice } from '@/lib/ai/prompts';
import { askJson, overrideSchema, textModel } from '@/lib/ai/providers';
import { imageSchema, localeSchema, markAnswer, paceSchema } from '@/lib/ai/schemas';
import { markFrom } from '@/lib/papers/answer';

const input = z.object({
  level: z.string().max(200), prompt: z.string().max(3000),
  parts: z.array(z.object({ id: z.string().max(60), label: z.string().max(8), ask: z.string().max(2000), marks: z.number(), answer: z.string().max(3000), points: z.array(z.object({ text: z.string().max(1200), marks: z.number() })).max(16), wrote: z.string().max(8000).default('') })).min(1).max(8),
  images: z.array(imageSchema).max(3).default([]), locale: localeSchema, pace: paceSchema, ai: overrideSchema, model: z.string().optional(),
});
/** Marks one written question with its mark scheme. */
export async function POST(request: Request) {
  const body = await readBody(request, input, 12);
  if ('error' in body) return body.error;
  const { ai, model, ...ask } = body.data;
  const config = textModel(ai, model);
  if (!config) return Response.json({ error: 'No AI model is connected.' }, { status: 409 });
  try {
    const answer = await askJson(config, markAnswer, {
      system: teacherVoice(ask.locale, ask.pace), signal: request.signal, images: ask.images,
      prompt: `You mark one question of ${ask.level}. ${ask.prompt}\n${ask.parts.map((p, i) => `\nPart ${i + 1} ${p.label} [${p.marks} marks]: ${p.ask}\nModel answer: ${p.answer}\nMark scheme:\n${p.points.map((x, k) => `${k + 1}. ${x.text} (${x.marks})`).join('\n')}\nThe student wrote: ${p.wrote.trim() ? student(p.wrote) : ask.images.length ? 'see the photo' : 'nothing'}`).join('\n')}\n${ask.images.length ? '\nThe photos show the student’s answer on paper. Read it carefully. Give no marks for what you cannot read.\n' : ''}\nMark like a fair examiner: the same idea in other words, in another language or with a small spelling mistake earns the marks. Another true answer that fits the question earns them too. In sums, right working earns its marks when only the last number is wrong. Nothing written earns nothing.\nReply as JSON: {"parts":[{"part":1,"given":[1,0,2]}],"good":["what was good, 1 or 2 short sentences"],"fix":["what is missing and how to get the marks next time, 1 to 3 short sentences"],"say":"one kind sentence"}. "given" has one number for every line of the mark scheme of that part, in the same order.`,
    });
    return Response.json(markFrom(ask.parts, answer));
  } catch (error) {
    return fail(error);
  }
}
