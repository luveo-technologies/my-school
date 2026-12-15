import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { fail, publicUrl, readBody } from '@/lib/ai/guard';
import { mediaModel, overrideSchema, plainError, refusal } from '@/lib/ai/providers';

const VOICES: Record<string, string> = { teacher: 'Kore', assistant: 'Charon', curious: 'Leda', joker: 'Puck', notes: 'Aoede', thinker: 'Orus' };

/** Gemini sends raw 16-bit sound. A small header turns it into a WAV file. */
function wav(pcm: Buffer, rate: number): Buffer {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

export async function POST(request: Request) {
  const body = await readBody(request, z.object({ text: z.string().min(1).max(1200), role: z.string().max(40), ai: overrideSchema }));
  if ('error' in body) return body.error;
  const { text, role, ai } = body.data;
  const config = mediaModel(ai, 'tts');
  if (!config?.model) return Response.json({ error: 'Cloud voices need a key and a voice model. The browser voice still works.' }, { status: 422 });
  try {
    if (config.provider === 'gemini') {
      const r = await new GoogleGenAI({ apiKey: config.key }).models.generateContent({ model: config.model, contents: text, config: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICES[role] ?? 'Kore' } } }, abortSignal: AbortSignal.timeout(40_000) } });
      const sound = r.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!sound?.data) throw new Error('The AI did not send any sound.');
      const raw = Buffer.from(sound.data, 'base64');
      const isRaw = !sound.mimeType || /l16|pcm/i.test(sound.mimeType);
      const file = isRaw ? wav(raw, Number(sound.mimeType?.match(/rate=(\d+)/)?.[1] ?? 24_000)) : raw;
      return new Response(new Uint8Array(file), { headers: { 'content-type': isRaw ? 'audio/wav' : sound.mimeType! } });
    }
    const r = await fetch(await publicUrl(`${config.baseUrl.replace(/\/+$/, '')}/audio/speech`), { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(40_000), headers: { 'content-type': 'application/json', authorization: `Bearer ${config.key}` }, body: JSON.stringify({ model: config.model, input: text, voice: 'alloy', response_format: 'mp3' }) });
    if (!r.ok) throw await refusal(r);
    const kind = r.headers.get('content-type') ?? 'audio/mpeg';
    if (!/^(audio\/|application\/octet-stream)/.test(kind)) throw new Error('The voice service did not send any sound.');
    return new Response(r.body, { headers: { 'content-type': kind } });
  } catch (error) {
    return fail(plainError(error));
  }
}
