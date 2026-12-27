import { cookies } from 'next/headers';
import { ACCESS_COOKIE, accessToken } from '@/lib/ai/access';
import { geminiKey, textModel } from '@/lib/ai/providers';
import { savedKeyNames } from '@/lib/server/keys';
import { memoryKind } from '@/lib/server/memory';
import { hasVoice } from '@/lib/server/voice';

export async function GET() {
  const text = textModel(undefined);
  const code = process.env.ACCESS_CODE;
  const jar = await cookies();
  const locked = !!code && jar.get(ACCESS_COOKIE)?.value !== (await accessToken(code));
  return Response.json({
    text: text ? { provider: text.provider, model: text.model } : null,
    image: !!geminiKey() || !!process.env.OPENAI_API_KEY,
    tts: !!geminiKey() || !!process.env.OPENAI_API_KEY,
    stt: !!geminiKey() || !!process.env.OPENAI_API_KEY,
    search: !!process.env.TAVILY_API_KEY || !!geminiKey(),
    docs: true,
    database: !!process.env.DATABASE_URL,
    memory: memoryKind(),
    /** Names only, so Settings can use a saved key without receiving its value. */
    savedSecrets: savedKeyNames(),
    /** The free voice is on this server, so it speaks without a download. */
    voice: hasVoice() && !locked,
    locked,
  });
}
