import { z } from 'zod';
import type { OutlineItem } from '@/types';
import { lineStream, message, readBody, wait } from '@/lib/ai/guard';
import { peek } from '@/lib/ai/json';
import { modelScene } from '@/lib/ai/page';
import { overrideSchema, textModel } from '@/lib/ai/providers';
import { noteInferwayFailure, noteInferwaySuccess } from '@/lib/ai/inferway-health';
import { localeSchema, paceSchema, topicSchema } from '@/lib/ai/schemas';
import { builtInScene } from '@/lib/tutor/outline';

const input = z.object({
  item: z.looseObject({ id: z.string().max(120), title: z.string().max(200), type: z.enum(['slide', 'quiz', 'interactive', 'code', 'pbl']), points: z.array(z.string().max(600)).max(12), want: z.enum(['simulation', 'game']).optional(), quest: z.object({ length: z.enum(['quick', 'medium', 'long']).optional(), style: z.enum(['challenge', 'experiment', 'model', 'survey', 'story', 'design', 'teach']).optional() }).optional() }),
  topic: topicSchema, courseTitle: z.string().max(200), locale: localeSchema, pace: paceSchema, seed: z.number(),
  material: z.string().max(60_000).default(''), earlier: z.array(z.string()).max(40).default([]), used: z.array(z.string().max(600)).max(80).default([]), fresh: z.boolean().optional(), change: z.object({ before: z.string().max(60_000), wish: z.string().max(3000) }).optional(),
  ai: overrideSchema, model: z.string().optional(),
});

/** Sends what the AI is writing while it writes, and the finished page on the last line. */
export async function POST(request: Request) {
  const body = await readBody(request, input, 2);
  if ('error' in body) return body.error;
  const { ai, model, ...ask } = body.data;
  const item = ask.item as OutlineItem;
  const config = textModel(ai, model);
  return lineStream(async (send) => {
    let warning = '';
    if (config) {
      try {
        let at = 0;
        let said = '';
        const scene = await modelScene(config, { ...ask, item }, (all) => {
          if (Date.now() - at < 700) return;
          at = Date.now();
          const text = peek(all);
          if (text && text !== said) send({ type: 'peek', text: (said = text), size: all.length });
        });
        if (config.provider === 'inferway') noteInferwaySuccess();
        return send({ type: 'page', scene, engine: 'model' });
      } catch (error) {
        if (config.provider === 'inferway') noteInferwayFailure(error);
        warning = message(error);
      }
    } else await wait(250);
    send({ type: 'page', scene: builtInScene(item, ask), engine: 'built-in', warning });
  });
}
