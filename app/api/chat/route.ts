import { z } from 'zod';
import { lineStream, message, readBody, wait } from '@/lib/ai/guard';
import { CHAT_TOOL_RULES, student, teacherVoice, tierNotes, WEB_RULES, WEB_TOOL_RULES } from '@/lib/ai/prompts';
import { parseChatProtocol, type ChatProtocolEvent } from '@/lib/ai/chat-protocol';
import { MAX_SEARCHES, searchWithAI } from '@/lib/ai/search';
import { overrideSchema, streamText, textModel, type ModelConfig } from '@/lib/ai/providers';
import { localeSchema, paceSchema, tierSchema, topicSchema, weakSchema } from '@/lib/ai/schemas';
import { localReply } from '@/lib/tutor/helpers';

const input = z.object({
  text: z.string().min(1).max(4000),
  mode: z.enum(['class', 'study', 'mentor']),
  topic: topicSchema, title: z.string().max(200).default(''), points: z.array(z.string().max(1500)).max(20).default([]),
  history: z.array(z.object({ role: z.string().max(40), text: z.string().max(4000) })).max(16).default([]),
  roles: z.array(z.object({ id: z.string(), name: z.string(), trait: z.string() })).max(8).default([]),
  material: z.string().max(30_000).default(''),
  web: z.string().max(12_000).default(''), asked: z.string().max(400).default(''),
  searchAi: overrideSchema,
  /** A short description of the current slide and the actual board state. */
  slide: z.string().max(12_000).default(''), boardOpen: z.boolean().default(false), boardShapes: z.number().int().min(0).max(1000).default(0),
  turn: z.number().default(0), locale: localeSchema, pace: paceSchema, tier: tierSchema, weak: weakSchema, ai: overrideSchema, model: z.string().optional(),
});

const JOB = {
  class: 'You run a small class. Answer the student’s question. Only the teacher explains. After the answer, one classmate may ask one short follow-up question that shows a new side of the idea, and nothing else. Never give the final answer to a problem they are still working on: give the next step and ask them to try it.',
  study: 'You help the student study with their own lessons and files. Answer from the files when the answer is there, and say so when it is not. Reply as the teacher. Be practical and short.',
  mentor: 'You are a project mentor. Help the student find the next small step themselves. If their project has code, show at most 5 lines of it. If it has levels and no code, never talk about code: help with the task, and never give the answer to a question of a level. Reply as the teacher.',
} as const;

async function collect(config: ModelConfig, system: string, prompt: string, signal: AbortSignal): Promise<string> {
  let answer = '';
  for await (const piece of streamText(config, { system, prompt, signal, ...(config.provider === 'inferway' ? { stream: false, maxTokens: 1800 } : {}) })) answer += piece;
  return answer;
}

export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  const { ai, model, ...ask } = body.data;
  const config = textModel(ai, model);
  return lineStream(async (send) => {
    let warning = '';
    let emitted = false;
    if (config) {
      const people = ask.roles.map((r) => `${r.id} (${r.name}: ${r.trait})`).join('; ') || 'teacher';
      const system = `${teacherVoice(ask.locale, ask.pace)}\n${JOB[ask.mode]}\n${WEB_TOOL_RULES}\n${CHAT_TOOL_RULES}\n${tierNotes(ask.tier, ask.topic, ask.weak)}`;
      let web = ask.web;
      let asked = ask.asked;
      let searchCount = 0;
      let searchFailed = false;
      let searchFeedback = '';
      const searchedQueries = new Set<string>();
      try {
        // The model chooses each search. Buffer the short answer so a tool request
        // cannot leak half of it into the chat, and allow different follow-up queries.
        for (let pass = 0; pass < 6; pass++) {
          const prompt = `Page: ${ask.title}\nMain points: ${ask.points.join('; ')}\n${ask.slide ? `Slide elements to refer to:\n${student(ask.slide)}\n` : ''}Whiteboard state: ${ask.boardOpen ? `open with ${ask.boardShapes} shapes` : 'closed'}.\n${ask.material ? `Files:\n${student(ask.material)}\n` : ''}${web ? `Web pages found for this question on ${new Date().toISOString().slice(0, 10)}:\n${student(web)}\n${WEB_RULES}\n` : ''}${asked ? `The requested search was: ${student(asked)}\n` : ''}${searchFailed ? 'The most recent web search returned no usable pages. Try a different focused search if the information is still needed, or say the limitation.\n' : ''}${searchCount ? `Searches already completed in this answer: ${[...searchedQueries].join(' | ')}. Do not repeat an identical query; if facts conflict, request a different focused search.\n` : ''}${searchFeedback ? `Search feedback: ${student(searchFeedback)}\n` : ''}${ask.history.length ? `Earlier:\n${ask.history.map((h) => `${h.role}: ${h.text}`).join('\n')}\n` : ''}The student says:\n${student(ask.text)}\n\nPeople in the room: ${people}.\nWrite each line as [[role]] text, for example [[teacher]] Let us look at it. Use at most 3 lines and 70 words in total. Use a whiteboard tool when the student asks to show, remove, or draw on it.`;
          const events = parseChatProtocol(await collect(config, system, prompt, request.signal));
          const search = events.find((event): event is Extract<ChatProtocolEvent, { type: 'search' }> => event.type === 'search');
          if (search) {
            const key = search.query.trim().toLowerCase();
            const canSearch = !searchedQueries.has(key) && searchCount < MAX_SEARCHES;
            if (canSearch) {
              // Preserve a board request made in the same answer, but do not stream
              // a partial prose answer before the search result arrives.
              for (const event of events) if (event.type === 'action') { send({ type: 'action', action: event.action }); emitted = true; }
              searchedQueries.add(key);
              searchCount++;
              send({ type: 'searching', searching: true });
              try {
                const found = await searchWithAI(search.query, ask.searchAi, request.signal);
                if (found.warning) send({ type: 'warning', warning: found.warning });
                if (found.sources.length) send({ type: 'sources', sources: found.sources.slice(0, 6) });
                web = [web, found.notes].filter(Boolean).join('\n').slice(0, 12_000);
                asked = search.query;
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
            searchFeedback = `The query "${search.query}" was already requested or the search safety limit was reached. Use the supplied notes and answer, or request a different focused search.`;
            if (pass < 5) continue;
          }
          const visible = events.filter((event) => event.type !== 'search');
          for (const event of visible) {
            if (event.type === 'turn') { send({ type: 'turn', role: event.role }); emitted = true; }
            if (event.type === 'text') { send({ type: 'text', text: event.text }); emitted = true; }
            if (event.type === 'action') { send({ type: 'action', action: event.action }); emitted = true; }
          }
          if (!visible.some((event) => event.type === 'turn' || event.type === 'text')) {
            const actions = visible.filter((event): event is Extract<ChatProtocolEvent, { type: 'action' }> => event.type === 'action');
            if (actions.length) {
              const action = actions.at(-1)!.action;
              send({ type: 'turn', role: 'teacher' });
              send({ type: 'text', text: action.type === 'CONTINUE' ? 'Continuing the lesson.' : action.type === 'WHITEBOARD_REMOVE' ? 'The whiteboard and its drawing have been removed.' : action.type === 'WHITEBOARD_HIDE' ? 'The whiteboard is closed.' : 'I have updated the whiteboard.' });
              emitted = true;
            } else if (!searchCount) warning = 'The AI sent an empty answer.';
          }
          if (emitted) return send({ type: 'done', engine: 'model', ...(warning ? { warning } : {}) });
          break;
        }
      } catch (error) {
        warning = message(error);
        if (emitted) return send({ type: 'done', engine: 'model', warning });
      }
    }
    for (const turn of localReply(ask)) {
      send({ type: 'turn', role: turn.role });
      const text = ask.locale === 'si' && turn.si ? turn.si : turn.text;
      // Send a formula whole, so it never shows half-drawn.
      for (const word of text.match(/\$[^$]+\$\S*\s*|\S+\s*/g) ?? []) {
        send({ type: 'text', text: word });
        await wait(22);
      }
      if (turn.si && ask.locale !== 'si') send({ type: 'si', text: turn.si });
    }
    send({ type: 'done', engine: 'built-in', warning });
  });
}
