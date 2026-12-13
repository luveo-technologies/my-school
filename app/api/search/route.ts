import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { fail, readBody } from '@/lib/ai/guard';
import { geminiKey, overrideSchema, type Override } from '@/lib/ai/providers';
import { freeSearch, tavily, type Found } from '@/lib/ai/web';
import { findArticle } from '@/lib/ai/wiki';
import { MODELS } from '@/lib/config';

/** Web pages for a lesson or a question. "openai" here means a Tavily key, because search has its own provider. */
const input = z.object({ query: z.string().min(2).max(300), ai: overrideSchema });

async function withKey(query: string, ai: Override): Promise<Found | null> {
  const key = ai?.provider === 'openai' ? ai.key : ai ? '' : process.env.TAVILY_API_KEY;
  if (key) return tavily(query, key);
  const gemini = ai?.provider === 'gemini' ? ai.key : ai ? '' : geminiKey();
  if (!gemini) return null;
  const r = await new GoogleGenAI({ apiKey: gemini }).models.generateContent({ model: ai?.model || MODELS.gemini.text, contents: `Find clear facts for a Grade 9 class about: ${query}. Give 5 short facts.`, config: { tools: [{ googleSearch: {} }], abortSignal: AbortSignal.timeout(30_000) } });
  const chunks = r.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  return { sources: chunks.flatMap((c) => (c.web?.uri ? [{ title: c.web.title ?? c.web.uri, url: c.web.uri }] : [])).slice(0, 6), notes: r.text ?? '', via: 'Google' };
}
export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  const { query, ai } = body.data;
  let warning = '';
  try {
    const own = await withKey(query, ai).catch(() => { warning = 'The search with your key did not work, so the free search was used.'; return null; });
    const found = own?.notes ? own : await freeSearch(query);
    if (found) return Response.json({ ...found, warning });
    const article = await findArticle(query);
    return Response.json(article ? { sources: [{ title: `${article.title} (Wikipedia)`, url: article.url }], notes: `== ${article.title} · wikipedia.org ==\n${article.text.slice(0, 7000)}`, via: 'Wikipedia', warning } : { sources: [], notes: '', via: '', skipped: true });
  } catch (error) {
    return fail(error);
  }
}
