import { z } from 'zod';
import { lineStream, message, readBody } from '@/lib/ai/guard';
import { objectStream, readJson } from '@/lib/ai/json';
import { PLAN_WEB_TOOL_RULES, planRules, student, teacherVoice, WEB_RULES } from '@/lib/ai/prompts';
import { MAX_SEARCHES, requestedWebSearch, searchWithAI, webRequestFrom } from '@/lib/ai/search';
import { overrideSchema, streamText, textModel } from '@/lib/ai/providers';
import { localeSchema, paceSchema, planAnswer } from '@/lib/ai/schemas';
import { planWish } from '@/lib/tutor/plan-chat';

const input = z.object({
  text: z.string().min(1).max(1000), title: z.string().max(200), prompt: z.string().max(3000).default(''), locale: localeSchema, pace: paceSchema,
  items: z.array(z.looseObject({ title: z.string().max(200), type: z.string().max(20), want: z.string().max(20).optional(), points: z.array(z.string().max(600)).max(12) })).max(40),
  history: z.array(z.object({ role: z.string().max(20), text: z.string().max(1200) })).max(12).default([]),
  web: z.string().max(12_000).default(''), asked: z.string().max(400).default(''),
  made: z.boolean().default(false), ai: overrideSchema, model: z.string().optional(), searchAi: overrideSchema,
});

export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  const { ai, model, searchAi, ...ask } = body.data;
  const config = textModel(ai, model);
  if (!config) return Response.json({ ...planWish(ask.text, ask.items as never, ask.title, ask.web, ask.asked), engine: 'built-in' });
  const pages = ask.items.map((item, index) => `${index + 1}. [${item.want ?? item.type}] ${item.title}: ${item.points.join('; ').slice(0, 260)}`).join('\n');
  return lineStream(async (send) => {
    let web = ask.web;
    let asked = ask.asked;
    let searchCount = 0;
    let searchFailed = false;
    let searchFeedback = '';
    const searchedQueries = new Set<string>();
    try {
      for (let pass = 0; pass < 6; pass++) {
        const prompt = `This is the plan of the lesson “${ask.title}”.\n${pages}\n${web ? `Web notes:\n${student(web)}\n${WEB_RULES}` : ''}${searchFailed ? 'The most recent search returned no usable pages. Try a different focused search if the information is still needed.\n' : ''}${searchCount ? `Searches already completed in this answer: ${[...searchedQueries].join(' | ')}. Do not repeat an identical query; if facts conflict, request a different focused search.\n` : ''}${searchFeedback ? `Search feedback: ${student(searchFeedback)}\n` : ''}${ask.history.length ? `\nEarlier in this chat:\n${ask.history.map((h) => `${h.role}: ${h.text}`).join('\n')}\n` : ''}The student says:\n${student(ask.text)}\n\nChange the plan only as requested. ${ask.made ? 'Pages are already written, so only use "add".' : ''} Page numbers refer to the list above. ${planRules(true)} ${PLAN_WEB_TOOL_RULES}\nOtherwise reply only as JSON: {"say":"what you did","add":[],"change":[],"remove":[],"move":[]}.`;
        let raw = '';
        let query: string | null = null;
        const read = objectStream();
        for await (const piece of streamText(config, { system: teacherVoice(ask.locale, ask.pace), prompt, signal: request.signal })) {
          raw += piece;
          for (const value of read(piece)) query ||= webRequestFrom(value);
        }
        query ||= requestedWebSearch(raw);
        if (query) {
          const key = query.trim().toLowerCase();
          const canSearch = !searchedQueries.has(key) && searchCount < MAX_SEARCHES;
          if (canSearch) {
            searchedQueries.add(key);
            searchCount++;
            send({ type: 'searching', searching: true });
            try {
              const found = await searchWithAI(query, searchAi, request.signal);
              if (found.warning) send({ type: 'warning', warning: found.warning });
              if (found.sources.length) send({ type: 'sources', sources: found.sources.slice(0, 6) });
              if (found.notes) { web = [web, found.notes].filter(Boolean).join('\n').slice(0, 12_000); asked = query; }
              searchFailed = !found.notes;
              searchFeedback = found.notes ? '' : 'The search returned no usable pages. Try a different focused query rather than repeating this one.';
            } catch (error) {
              if (request.signal.aborted) throw error;
              send({ type: 'warning', warning: message(error) });
              searchFailed = true;
              searchFeedback = 'The search failed. Try a different focused query if more information is needed.';
            } finally { send({ type: 'searching', searching: false }); }
            continue;
          }
          searchFeedback = `The query "${query}" was already requested or the search safety limit was reached. Return the plan change using the supplied notes, or request a different focused search.`;
          if (pass < 5) continue;
        }
        let change: unknown;
        for (const value of objectStream()(raw)) {
          const parsed = planAnswer.safeParse(value);
          if (parsed.success) change = parsed.data;
        }
        if (!change) {
          const parsed = planAnswer.safeParse(readJson(raw));
          if (parsed.success) change = parsed.data;
        }
        if (!change) throw new Error('The AI sent an invalid plan change. Please try again.');
        const value = change as { say: string; add: unknown[]; change: unknown[]; remove: number[]; move: unknown[] };
        if (ask.made) { value.change = []; value.remove = []; value.move = []; }
        send({ type: 'done', change: value, engine: 'model', ...(asked ? { asked } : {}), ...(web !== ask.web ? { web } : {}) });
        return;
      }
      throw new Error('The AI could not produce a valid plan after the requested searches. Please try again.');
    } catch (error) {
      send({ type: 'error', message: message(error) });
    }
  });
}
