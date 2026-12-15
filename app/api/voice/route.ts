import { z } from 'zod';
import { fail, readBody } from '@/lib/ai/guard';
import { hasVoice, say } from '@/lib/server/voice';
import { VOICES } from '@/lib/voice/voices';

const input = z.object({ text: z.string().min(1).max(600), voice: z.string().refine((v) => VOICES.some((x) => x.id === v)), speed: z.number().min(0.5).max(2).default(1) });

/** One or two sentences in the free voice, as MP3. No key and no other company is needed. */
export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  if (!hasVoice()) return Response.json({ error: 'This server does not have the free voice.' }, { status: 503 });
  try {
    const { mp3, samples } = await say(body.data.text, body.data.voice, body.data.speed);
    return new Response(new Uint8Array(mp3), { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store', 'x-samples': String(samples) } });
  } catch (error) {
    return fail(error, 503);
  }
}
