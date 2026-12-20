import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { fail, publicUrl, readBody } from '@/lib/ai/guard';
import { modelsFor, type RawModel } from '@/lib/ai/model-list';
import { mediaModel, ModelError, overrideSchema, plainError, refusal, textModel, type ModelConfig } from '@/lib/ai/providers';

const input = z.object({ kind: z.enum(['text', 'image', 'tts', 'stt']), ai: overrideSchema });
const NO_LIST = 'This service does not share a list of its models. Type the name of the model.';

async function rawModels(config: ModelConfig): Promise<RawModel[]> {
  const signal = AbortSignal.timeout(20_000);
  if (config.provider === 'gemini') {
    const all: RawModel[] = [];
    for await (const m of await new GoogleGenAI({ apiKey: config.key }).models.list({ config: { pageSize: 200, abortSignal: signal } })) all.push(m as RawModel);
    return all;
  }
  const r = await fetch(await publicUrl(`${config.baseUrl.replace(/\/+$/, '')}/models`), { redirect: 'error', signal, headers: { authorization: `Bearer ${config.key}` } });
  if (r.status === 404 || r.status === 405) throw new ModelError(NO_LIST);
  if (!r.ok) throw await refusal(r);
  const text = await r.text();
  if (text.length > 8_000_000) throw new ModelError('The list of models is too long. Type the name of the model.');
  const body = JSON.parse(text) as RawModel[] | { data?: RawModel[]; models?: RawModel[] };
  return Array.isArray(body) ? body : (body.data ?? body.models ?? []);
}

/** The models a key can use. Asking for them also shows whether the key works, and costs nothing. */
export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  const { kind, ai } = body.data;
  const config = kind === 'text' ? textModel(ai) : mediaModel(ai, kind);
  if (!config) return Response.json({ error: 'Add an AI key in Settings first.' }, { status: 422 });
  try {
    return Response.json({ models: modelsFor(kind, await rawModels(config), config.provider === 'gemini') });
  } catch (error) {
    return fail(error instanceof SyntaxError ? new ModelError(NO_LIST) : plainError(error));
  }
}
