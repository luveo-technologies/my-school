import { z } from 'zod';
import { fail, readBody } from '@/lib/ai/guard';
import { askText, overrideSchema, textModel } from '@/lib/ai/providers';

export async function POST(request: Request) {
  const body = await readBody(request, z.object({ ai: overrideSchema }));
  if ('error' in body) return body.error;
  const config = textModel(body.data.ai);
  if (!config) return Response.json({ error: 'There is no key to test yet.' }, { status: 422 });
  const started = Date.now();
  try {
    const text = await askText(config, { system: 'Reply with one word.', prompt: 'Say OK.' });
    return Response.json({ ok: !!text, model: config.model, ms: Date.now() - started });
  } catch (error) {
    return fail(error);
  }
}
