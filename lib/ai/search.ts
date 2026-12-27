import 'server-only';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { MODELS } from '@/lib/config';
import { geminiKey, overrideKey, type Override } from './providers';
import { deepSearch, tavily, type Found } from './web';
import { findArticle } from './wiki';
import { readJson } from './json';

/** The model may search as often as it needs, up to this safety cap per answer. */
export const MAX_SEARCHES = 8;

export const webRequestSchema = z.object({
  tool: z.enum(['web_search', 'search_web', 'websearch']),
  query: z.string().min(2).max(300),
  /** What the results must contain to satisfy the model, for example "a definition and one example". */
  criteria: z.string().max(200).optional(),
});

/** Read only an explicit web-search tool request from model output. The query is used exactly as the model wrote it. */
export function webRequestFrom(value: unknown): string | null {
  const checked = webRequestSchema.safeParse(value);
  if (!checked.success) return null;
  const query = checked.data.query.replace(/\s+/g, ' ').trim();
  const criteria = checked.data.criteria?.replace(/\s+/g, ' ').trim();
  return criteria ? `${query} (${criteria})`.slice(0, 300) : query;
}
export function requestedWebSearch(text: string): string | null {
  return webRequestFrom(readJson(text));
}

export interface AISearchResult extends Found {
  warning?: string;
  skipped?: boolean;
}

/** The existing search-provider precedence, shared by explicit searches and AI tool calls. */
async function withKey(query: string, ai: Override, signal?: AbortSignal): Promise<Found | null> {
  const key = ai?.provider === 'openai' ? overrideKey(ai) : ai ? '' : process.env.TAVILY_API_KEY;
  if (key) return tavily(query, key, signal);
  const gemini = ai?.provider === 'gemini' ? overrideKey(ai) : ai ? '' : geminiKey();
  if (!gemini) return null;
  const timeout = AbortSignal.timeout(30_000);
  const abortSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const r = await new GoogleGenAI({ apiKey: gemini }).models.generateContent({
    model: ai?.model || MODELS.gemini.text,
    contents: `Find clear facts for a Grade 9 class about: ${query}. Give 5 short facts.`,
    config: { tools: [{ googleSearch: {} }], abortSignal },
  });
  const chunks = r.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  return { sources: chunks.flatMap((c) => (c.web?.uri ? [{ title: c.web.title ?? c.web.uri, url: c.web.uri }] : [])).slice(0, 6), notes: r.text ?? '', via: 'Google' };
}

/**
 * Search only when called. The AI does not get to trigger this implicitly:
 * its route must first receive an explicit web_search tool request.
 */
export async function searchWithAI(query: string, ai?: Override, signal?: AbortSignal): Promise<AISearchResult> {
  const clean = query.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (clean.length < 2) return { sources: [], notes: '', via: '', skipped: true };
  let warning = '';
  let own: Found | null = null;
  try {
    own = await withKey(clean, ai, signal).catch((error) => {
      if (signal?.aborted) throw error;
      warning = 'The search with your key did not work, so the free search was used.';
      return null;
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    warning = 'The web search did not work. This answer is without the web.';
  }
  if (own?.notes) return { ...own, warning };
  try {
    const found = await deepSearch(clean, signal);
    if (found) return { ...found, warning };
  } catch (error) {
    if (signal?.aborted) throw error;
    warning ||= 'The web search did not work. This answer is without the web.';
  }
  try {
    const article = await findArticle(clean, { raw: true });
    if (article) return { sources: [{ title: `${article.title} (Wikipedia)`, url: article.url }], notes: `== ${article.title} · wikipedia.org ==\n${article.text.slice(0, 7000)}`, via: 'Wikipedia', warning };
  } catch (error) {
    if (signal?.aborted) throw error;
    warning ||= 'The encyclopedia could not be reached.';
  }
  return { sources: [], notes: '', via: '', skipped: true, warning };
}
