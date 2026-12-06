import { z } from 'zod';
import { fail, readBody } from '@/lib/ai/guard';
import { planRules, student, teacherVoice } from '@/lib/ai/prompts';
import { askJson, overrideSchema, textModel } from '@/lib/ai/providers';
import { localeSchema, paceSchema, planAnswer } from '@/lib/ai/schemas';
import { planWish } from '@/lib/tutor/plan-chat';
import type { OutlineItem } from '@/types';

const input = z.object({
  text: z.string().min(1).max(1000), title: z.string().max(200), prompt: z.string().max(3000).default(''), locale: localeSchema, pace: paceSchema,
  items: z.array(z.looseObject({ title: z.string().max(200), type: z.string().max(20), want: z.string().max(20).optional(), points: z.array(z.string().max(600)).max(12) })).max(40),
  history: z.array(z.object({ role: z.string().max(20), text: z.string().max(1200) })).max(12).default([]),
  /** Pages of a finished lesson can only be added to. */
  made: z.boolean().default(false),
  ai: overrideSchema, model: z.string().optional(),
});
export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  const { ai, model, ...ask } = body.data;
  const config = textModel(ai, model);
  if (!config) return Response.json({ ...planWish(ask.text, ask.items as unknown as OutlineItem[], ask.title), engine: 'built-in' });
  const pages = ask.items.map((i, k) => `${k + 1}. [${i.type === 'pbl' ? 'project' : i.want ?? i.type}] ${i.title}: ${i.points.join('; ').slice(0, 260)}`).join('\n');
  try {
    const answer = await askJson(config, planAnswer, {
      system: teacherVoice(ask.locale, ask.pace), signal: request.signal,
      prompt: `This is the plan of the lesson “${ask.title}”.\n${pages}\n${ask.history.length ? `Earlier in this chat:\n${ask.history.map((h) => `${h.role}: ${h.text}`).join('\n')}\n` : ''}The student says:\n${student(ask.text)}\n\nChange the plan the way the student wants, and only that. ${ask.made ? 'The pages are already written, so only use "add".' : ''} When the student only asks something, answer it in "say" and change nothing. Page numbers are the ones in the list above. "after" is the page that a new page comes after.\n${planRules(true)}\nReply as JSON: {"say":"what you did, 1 or 2 short sentences","add":[{"after":3,"title":"…","type":"slide|quiz|simulation|game|project","points":["…"]}],"change":[{"page":2,"title":"…","points":["…"]}],"remove":[5],"move":[{"page":6,"to":3}]}. Leave out the lists you do not need.`,
    });
    if (ask.made) Object.assign(answer, { change: [], remove: [], move: [] });
    return Response.json({ ...answer, engine: 'model' });
  } catch (error) {
    return fail(error);
  }
}
