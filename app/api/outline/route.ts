import { z } from 'zod';
import { lineStream, message, readBody, wait } from '@/lib/ai/guard';
import { objectStream } from '@/lib/ai/json';
import { inferwayVoice, PLAN_WEB_TOOL_RULES, planRules, student, teacherVoice } from '@/lib/ai/prompts';
import { MAX_SEARCHES, requestedWebSearch, searchWithAI, webRequestFrom } from '@/lib/ai/search';
import { overrideSchema, streamText, textModel } from '@/lib/ai/providers';
import { planInParts } from '@/lib/ai/outline-parts';
import { noteInferwayFailure, noteInferwaySuccess } from '@/lib/ai/inferway-health';
import { localeSchema, outlineLine, paceSchema } from '@/lib/ai/schemas';
import type { OutlineItem } from '@/types';
import { guessTopic } from '@/lib/content/topics';
import { builtInOutline, cleanTitle, NO_ARTICLE } from '@/lib/tutor/outline';
import { arrange, cleanPoints, minutesIn } from '@/lib/tutor/plan';

const input = z.object({
  prompt: z.string().min(2).max(6000), pace: paceSchema, locale: localeSchema, interactive: z.boolean(),
  material: z.string().max(60_000).default(''), sources: z.string().max(24_000).default(''), seed: z.number(),
  ai: overrideSchema, model: z.string().optional(), searchAi: overrideSchema,
});
type Source = { title: string; url: string };

export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  const { ai, model, searchAi, ...ask } = body.data;
  const config = textModel(ai, model);
  return lineStream(async (send) => {
    let warning = '';
    // Keep explicit search results available to the built-in fallback too.
    let sources = ask.sources;
    let searchNotes = '';
    let searchQuery = '';
    let foundSources: Source[] = [];
    if (config) {
      const title = cleanTitle(ask.prompt);
      const topic = guessTopic(ask.prompt);
      send({ type: 'start', title, topic, engine: 'model' });
      const inferway = config.provider === 'inferway';
      const minutes = minutesIn(ask.prompt);
      const pages = minutes ? Math.max(5, Math.min(14, Math.round(minutes / 3) + 3)) : ask.interactive ? 10 : 8;
      let searchCount = 0;
      let searchFailed = false;
      let searchFeedback = '';
      const searchedQueries = new Set<string>();
      const items: OutlineItem[] = [];
      // The model chooses each query. A small safety bound prevents an endless
      // loop while still allowing several different searches for conflicting facts.
      const maxAttempts = MAX_SEARCHES * 2;
      const maxSearches = MAX_SEARCHES;
      try {
        if (inferway) {
          // Small parts: a title, then the page list, then the contents for each half of the pages.
          const collect = async (prompt: string, maxTokens: number, thinking?: 'off') => {
            let out = '';
            for await (const piece of streamText(config, { system: inferwayVoice(ask.locale), prompt, signal: request.signal, maxTokens, thinking, silenceMs: 45_000, timeoutMs: 60_000 })) out += piece;
            return out;
          };
          const plan = await planInParts({
            request: ask.prompt, pages, kinds: `slide|quiz${ask.interactive ? '|simulation|game' : ''}|project`, call: collect,
            log: (line) => console.log('[lesson]', JSON.stringify(line)),
            search: async (query) => {
              searchQuery = query;
              send({ type: 'searching', searching: true });
              try {
                const found = await searchWithAI(query, searchAi, request.signal);
                if (found.warning) send({ type: 'warning', warning: found.warning });
                foundSources = [...foundSources, ...found.sources].filter((source, i, all) => all.findIndex((other) => other.url === source.url) === i).slice(0, 12);
                if (found.notes) {
                  searchNotes = [searchNotes, found.notes].filter(Boolean).join('\n').slice(0, 20_000);
                  sources = [sources, found.notes].filter(Boolean).join('\n').slice(0, 24_000);
                }
                return found.notes;
              } catch (error) {
                if (request.signal.aborted) throw error;
                warning = message(error);
                return '';
              } finally {
                send({ type: 'searching', searching: false });
              }
            },
          });
          const partItems: OutlineItem[] = [];
          plan.pages.forEach((page) => {
            const parsed = outlineLine.safeParse({ title: page.title, type: page.type, points: page.points.length ? page.points : [page.title] });
            if (parsed.success && !partItems.some((item) => item.title === parsed.data.title)) partItems.push({ ...parsed.data, points: cleanPoints(parsed.data.points, parsed.data.type), id: `p${ask.seed}-${partItems.length}` });
          });
          if (partItems.length < 2) throw new Error('The AI did not send a plan.');
          noteInferwaySuccess();
          const arranged = arrange(partItems, { topic: title, id: (key) => `p${ask.seed}-${key}`, fill: false });
          send({ type: 'all', items: arranged, ...(searchNotes ? { notes: searchNotes, sources: foundSources, asked: searchQuery } : {}) });
          return send({ type: 'done' });
        }
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          const notes = `${ask.material ? `Uploaded material:\n${student(ask.material.slice(0, inferway ? 4_000 : 14_000))}\n` : ''}${sources ? `Web notes. Use only facts that fit this class and cite their websites:\n${student(sources.slice(0, inferway ? 2_000 : 9_000))}\n` : ''}${searchFailed ? 'The most recent search returned no usable pages. Try a different focused search if the information is still needed, or say that information is missing.\n' : ''}${searchCount ? `Searches already completed in this answer: ${[...searchedQueries].join(' | ')}. Do not repeat an identical query; if facts conflict, request a different focused search.\n` : ''}${searchFeedback ? `Search feedback: ${student(searchFeedback)}\n` : ''}`;
          const prompt = inferway
            ? `Make an original ${pages}-page Grade 9 lesson for this request, exactly as the student wrote it: ${student(ask.prompt)}${notes ? `\n${notes}` : ''}\n${planRules(ask.interactive)}\n${PLAN_WEB_TOOL_RULES} For quiz items, use points as a short description of the skill to assess, not the question or answer. Return exactly ${pages} JSON objects, one per line, each with title, type ("slide|quiz${ask.interactive ? '|simulation|game' : ''}|project"), and points (one or two short strings of at most 100 characters). Do not explain or show reasoning.`
            : `Plan a class for this request.\n${student(ask.prompt)}\n${notes}\nPlan ${pages === 5 ? '5 or 6' : `${pages - 1} to ${pages}`} pages.${minutes ? ` The student has about ${minutes} minutes, so choose what matters most and leave out activities that do not fit.` : ''}\n${planRules(ask.interactive)}\n${PLAN_WEB_TOOL_RULES}\nWrite one JSON object per line and nothing else: {"title":"…","type":"slide|quiz${ask.interactive ? '|simulation|game' : ''}|project","points":["…","…"]}`;
          const read = objectStream();
          const batch: OutlineItem[] = [];
          let raw = '';
          let query: string | null = null;
          for await (const piece of streamText(config, {
            system: inferway ? inferwayVoice(ask.locale) : teacherVoice(ask.locale, ask.pace),
            prompt: `${prompt}${attempt ? '\nYour last answer did not contain a usable complete plan. Write the whole plan, or one explicit web_search request if information is missing.' : ''}`,
            signal: request.signal,
            ...(inferway ? { maxTokens: Math.min(2_500, Math.max(1_200, pages * 200)), silenceMs: 45_000, timeoutMs: 110_000 } : {}),
          })) {
            raw += piece;
            for (const value of read(piece)) {
              query ||= webRequestFrom(value);
              const parsed = outlineLine.safeParse(value);
              if (!parsed.success || batch.some((item) => item.title === parsed.data.title) || items.some((item) => item.title === parsed.data.title)) continue;
              batch.push({ ...parsed.data, points: cleanPoints(parsed.data.points, parsed.data.type), id: `p${ask.seed}-${items.length + batch.length}` });
            }
          }
          query ||= requestedWebSearch(raw);
          if (query) {
            // A tool response is not a plan. Discard that attempt, including any
            // JSON objects that happened to precede the tool request.
            batch.length = 0;
            const key = query.trim().toLowerCase();
            const canSearch = !searchedQueries.has(key) && searchCount < maxSearches;
            if (canSearch) {
              items.length = 0;
              searchedQueries.add(key);
              searchCount++;
              searchQuery = query;
              send({ type: 'searching', searching: true });
              try {
                const found = await searchWithAI(query, searchAi, request.signal);
                if (found.warning) send({ type: 'warning', warning: found.warning });
                foundSources = [...foundSources, ...found.sources].filter((source, i, all) => all.findIndex((other) => other.url === source.url) === i).slice(0, 12);
                if (found.notes) {
                  searchNotes = [searchNotes, found.notes].filter(Boolean).join('\n').slice(0, 20_000);
                  sources = [sources, found.notes].filter(Boolean).join('\n').slice(0, 24_000);
                }
                searchFailed = !found.notes;
                searchFeedback = found.notes ? '' : 'The search returned no usable pages. Try a different focused query rather than repeating this one.';
              } catch (error) {
                if (request.signal.aborted) throw error;
                warning = message(error);
                searchFailed = true;
                searchFeedback = 'The search failed. Try a different focused query if more information is needed.';
              } finally {
                send({ type: 'searching', searching: false });
              }
              continue;
            }
            searchFeedback = `The query "${query}" was already requested or the search safety limit was reached. Use the supplied notes and return a plan, or request a different focused search.`;
            if (attempt < maxAttempts - 1) continue;
            items.length = 0;
          }
          items.push(...batch);
          const enough = items.length > 0 && (inferway || items.filter((item) => item.type === 'slide').length >= 3 || attempt === maxAttempts - 1);
          if (enough) {
            if (inferway) noteInferwaySuccess();
            const arranged = arrange(items, { topic: title, id: (key) => `p${ask.seed}-${key}`, fill: false });
            send({ type: 'all', items: arranged, ...(searchNotes ? { notes: searchNotes, sources: foundSources, asked: searchQuery } : {}) });
            return send({ type: 'done' });
          }
        }
        warning ||= 'The AI did not send a plan, so the app made one.';
      } catch (error) {
        if (config.provider === 'inferway') noteInferwayFailure(error);
        warning = message(error);
      }
    }
    // Never look up Wikipedia or a search provider behind the student's back.
    // Supplied notes may come from an explicit search; otherwise an empty plan
    // is more honest than placeholder lessons or unrelated articles.
    const plan = builtInOutline({ ...ask, web: sources });
    if (!plan.items.length && !ask.material.trim() && !sources) warning ||= NO_ARTICLE;
    send({ type: 'start', title: plan.title, topic: plan.topic, engine: 'built-in', warning, ...(searchNotes ? { notes: searchNotes, sources: foundSources, asked: searchQuery } : {}) });
    for (const item of plan.items) {
      await wait(180);
      send({ type: 'item', item });
    }
    send({ type: 'done' });
  });
}
