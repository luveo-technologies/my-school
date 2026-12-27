import { z } from 'zod';
import { readJson } from './json';
import { webRequestFrom } from './search';

/**
 * Plans a lesson in small parts so that no single model call has to write a
 * long answer: first a title, then the page titles and types, then the points
 * for each half of the pages. A slow provider can then never time out one big reply.
 */
export interface PlannedPage { title: string; type: string; points: string[] }
export interface PartsPlan { title: string; pages: PlannedPage[]; notes: string }

export interface PartsOptions {
  /** The student's request, exactly as typed. */
  request: string;
  pages: number;
  /** The page types allowed, for example "slide|quiz|project". */
  kinds: string;
  /** One model call. It gets a small prompt and returns the text of its answer. */
  call: (prompt: string, maxTokens: number, thinking?: 'off') => Promise<string>;
  /** One web search for the query the model asked for. Returns its notes, or '' when none. */
  search: (query: string) => Promise<string>;
  /** Receives the timing of each step, for the server log. */
  log?: (line: Record<string, unknown>) => void;
}

const MAX_FORMAT_TRIES = 3;
const pageLine = z.object({ title: z.string().min(2).max(140), type: z.string().min(2).max(20) });
const contentLine = z.object({ title: z.string().min(1).max(140), points: z.array(z.string().max(300)).max(4).default([]) });

/** Each non-empty line of an answer that is a JSON object. Other lines are ignored. */
function objectsIn(answer: string): Record<string, unknown>[] {
  return answer.split('\n').map((line) => line.trim()).filter(Boolean).flatMap((line) => {
    try {
      const value = readJson(line);
      return value && typeof value === 'object' && !Array.isArray(value) ? [value as Record<string, unknown>] : [];
    } catch {
      return [];
    }
  });
}

/** One model call, timed and logged. A failure names the step, so the message says where it stopped. */
async function step(o: PartsOptions, name: string, prompt: string, maxTokens: number, thinking?: 'off'): Promise<string> {
  const started = Date.now();
  try {
    const answer = await o.call(prompt, maxTokens, thinking);
    o.log?.({ step: name, ms: Date.now() - started, chars: answer.length });
    return answer;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    o.log?.({ step: name, ms: Date.now() - started, failed: reason });
    throw new Error(`Lesson step "${name}" did not finish. ${reason}`);
  }
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export async function planInParts(o: PartsOptions): Promise<PartsPlan> {
  // 1. A title for what the student asked, from the student's own words.
  const titleAnswer = await step(o, 'title', 
    `Give a short title, at most 8 words, for a Grade 9 lesson requested like this:\n<student>\n${o.request}\n</student>\nReply with only {"title":"..."}`,
    200,
  );
  const titleFound = objectsIn(titleAnswer).map((row) => row.title).find((t): t is string => typeof t === 'string' && t.trim().length >= 2);
  const title = (titleFound ?? o.request).trim().slice(0, 140);

  // 2. The page list in chunks of at most 4 pages, so every reply is short and quick.
  //    The model may ask for one search before a chunk; its notes go into the next call.
  let notes = '';
  const planned: { title: string; type: string }[] = [];
  const CHUNK = 4;
  for (let from = 0; from < o.pages; from += CHUNK) {
    const to = Math.min(o.pages, from + CHUNK);
    let got: { title: string; type: string }[] = [];
    for (let attempt = 0; attempt < MAX_FORMAT_TRIES && got.length === 0; attempt++) {
      const answer = await step(
        o,
        `pages ${from + 1}-${to}${attempt ? ` try ${attempt + 1}` : ''}`,
        `Plan pages ${from + 1} to ${to} of a ${o.pages}-page lesson:\n<student>\n${o.request}\n</student>\n${planned.length ? `Pages already planned, do not repeat them: ${planned.map((page) => page.title).join('; ')}\n` : ''}${notes ? `Web notes:\n${notes}\n` : ''}Reply with one JSON object per line, each with only "title" and "type" (one of ${o.kinds}). Exactly ${to - from} lines. No points yet. If information is missing, reply with one line {"tool":"search_web","query":"a focused search","criteria":"what the results must contain"} and nothing else.`,
        400,
        'off',
      );
      const rows = objectsIn(answer);
      const query = rows.map((row) => webRequestFrom(row)).find((q): q is string => !!q);
      if (query) {
        notes = [notes, await o.search(query)].filter(Boolean).join('\n').slice(0, 12_000);
        continue;
      }
      got = rows.flatMap((row) => {
        const found = pageLine.safeParse(row);
        return found.success ? [found.data] : [];
      }).filter((page) => !planned.some((other) => same(other.title, page.title))).slice(0, to - from);
    }
    planned.push(...got);
  }
  if (planned.length < 2) throw new Error('The AI did not send a plan.');

  // 3. The contents, one half of the pages at a time.
  const half = Math.ceil(planned.length / 2);
  const groups = [planned.slice(0, half), planned.slice(half)].filter((group) => group.length);
  const pages: PlannedPage[] = [];
  for (const group of groups) {
    const answer = await step(o, `contents ${groups.indexOf(group) + 1} of ${groups.length}`,
      `Write the contents for these pages of a lesson called "${title}":\n${group.map((page, i) => `${i + 1}. ${page.title} (${page.type})`).join('\n')}\n${notes ? `Web notes, use only facts that fit and cite their websites:\n${notes}\n` : ''}For each page write two short teaching points, each under 100 characters. Reply with one JSON object per line: {"title":"the exact page title","points":["...","..."]}. Nothing else.`,
      1_500,
      'off',
    );
    const written = objectsIn(answer).flatMap((row) => {
      const found = contentLine.safeParse(row);
      return found.success ? [found.data] : [];
    });
    group.forEach((page, i) => {
      const match = written.find((w) => same(w.title, page.title)) ?? written[i];
      pages.push({ title: page.title, type: page.type, points: match?.points ?? [] });
    });
  }
  return { title, pages, notes };
}
