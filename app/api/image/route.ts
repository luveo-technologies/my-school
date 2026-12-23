import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { fail, publicUrl, readBody } from '@/lib/ai/guard';
import { mediaModel, overrideSchema, plainError, refusal } from '@/lib/ai/providers';

export async function POST(request: Request) {
  const body = await readBody(request, z.object({ prompt: z.string().min(3).max(1200), ai: overrideSchema }));
  if ('error' in body) return body.error;
  const config = mediaModel(body.data.ai, 'image');
  if (!config) return Response.json({ error: 'Pictures need an AI key. Add one in Settings, or upload your own picture.' }, { status: 422 });
  const prompt = `${body.data.prompt}. Clear picture for a school lesson for 14 year olds. No text in the picture.`;
  try {
    if (config.provider === 'gemini') {
      const r = await new GoogleGenAI({ apiKey: config.key }).models.generateContent({ model: config.model, contents: prompt, config: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '16:9' }, abortSignal: AbortSignal.timeout(90_000) } });
      const image = r.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!image) throw new Error('The AI did not send a picture.');
      return Response.json({ dataUrl: `data:${image.mimeType};base64,${image.data}` });
    }
    const r = await fetch(await publicUrl(`${config.baseUrl.replace(/\/+$/, '')}/images/generations`), { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(90_000), headers: { 'content-type': 'application/json', authorization: `Bearer ${config.key}` }, body: JSON.stringify({ model: config.model, prompt, size: '1536x1024' }) });
    if (!r.ok) throw await refusal(r);
    const { data } = (await r.json()) as { data: { b64_json?: string }[] };
    if (!data[0]?.b64_json) throw new Error('The AI did not send a picture.');
    return Response.json({ dataUrl: `data:image/png;base64,${data[0].b64_json}` });
  } catch (error) {
    return fail(plainError(error));
  }
}
