import { GoogleGenAI } from '@google/genai';
import { fail, publicUrl } from '@/lib/ai/guard';
import { mediaModel, overrideSchema, plainError, refusal } from '@/lib/ai/providers';

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length') ?? 0) > 12_000_000) return Response.json({ error: 'That recording is too long.' }, { status: 413 });
  try {
    const form = await request.formData();
    const audio = form.get('audio');
    if (!(audio instanceof File)) return Response.json({ error: 'No recording was sent.' }, { status: 400 });
    const parsed = overrideSchema.safeParse(form.get('ai') ? JSON.parse(String(form.get('ai'))) : undefined);
    if (!parsed.success) return Response.json({ error: 'The AI settings are not valid.' }, { status: 400 });
    const config = mediaModel(parsed.data, 'stt');
    if (!config) return Response.json({ error: 'Voice typing needs an AI key in this browser.' }, { status: 422 });
    if (config.provider === 'gemini') {
      const data = Buffer.from(await audio.arrayBuffer()).toString('base64');
      const r = await new GoogleGenAI({ apiKey: config.key }).models.generateContent({ model: config.model, contents: [{ role: 'user', parts: [{ inlineData: { mimeType: audio.type.split(';')[0] || 'audio/webm', data } }, { text: 'Write down exactly what is said, in the language that is spoken (English or Sinhala). Only the words.' }] }], config: { abortSignal: AbortSignal.timeout(40_000) } });
      return Response.json({ text: r.text?.trim() ?? '' });
    }
    const send = new FormData();
    send.set('file', audio, 'speech.webm');
    send.set('model', config.model);
    const r = await fetch(await publicUrl(`${config.baseUrl.replace(/\/+$/, '')}/audio/transcriptions`), { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(40_000), headers: { authorization: `Bearer ${config.key}` }, body: send });
    if (!r.ok) throw await refusal(r);
    return Response.json({ text: ((await r.json()) as { text?: string }).text ?? '' });
  } catch (error) {
    return fail(plainError(error));
  }
}
