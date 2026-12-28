import { z } from 'zod';
import type { ActionDraft, BoardShape } from '@/types';
import { drawBoard } from '@/lib/content/board';
import { readJson } from './json';

export type ChatProtocolEvent =
  | { type: 'turn'; role: string }
  | { type: 'text'; text: string }
  | { type: 'search'; query: string }
  | { type: 'action'; action: ActionDraft };

const TOKEN = /\[\[\s*tool:(web_search|websearch|whiteboard)\s*\]\]\s*|\[\[\s*(?:role:)?([a-z][a-z-]*)\s*\]\]\s*/gi;
const webCall = z.object({ query: z.string().min(2).max(300) });
const boardCall = z.object({
  action: z.enum(['show', 'open', 'hide', 'close', 'remove', 'continue', 'draw']),
  clear: z.boolean().optional(),
  write: z.array(z.string().max(120)).max(5).optional(),
  flow: z.array(z.string().max(60)).max(8).optional(),
  loop: z.boolean().optional(),
  draw: z.array(z.record(z.string(), z.unknown())).max(24).optional(),
  say: z.string().max(700).optional(),
});

function objectOf(body: string): Record<string, unknown> | undefined {
  const value = readJson(body);
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function searchEvent(body: string): ChatProtocolEvent | null {
  // A search is a deliberate tool call, not a licence to search arbitrary prose.
  const checked = webCall.safeParse(objectOf(body));
  return checked.success ? { type: 'search', query: checked.data.query } : null;
}

function boardEvent(body: string): ChatProtocolEvent | null {
  if (body.trim().toLowerCase() === 'continue') return { type: 'action', action: { type: 'CONTINUE' } };
  const checked = boardCall.safeParse(objectOf(body));
  if (!checked.success) return null;
  const { action, clear, write = [], flow = [], loop, draw = [] } = checked.data;
  if (action === 'show' || action === 'open') return { type: 'action', action: { type: 'WHITEBOARD_OPEN', clear: false } };
  if (action === 'hide' || action === 'close') return { type: 'action', action: { type: 'WHITEBOARD_HIDE', ...(clear === undefined ? {} : { clear }) } };
  if (action === 'remove') return { type: 'action', action: { type: 'WHITEBOARD_REMOVE', clear: clear ?? true } };
  if (action === 'continue') return { type: 'action', action: { type: 'CONTINUE' } };
  if (!write.length && !flow.length && !draw.length) return null;
  const drawn = drawBoard([{ write, flow, loop, draw: draw as BoardShape[], say: '' }])[0];
  return { type: 'action', action: { type: 'WHITEBOARD_DRAW', clear: clear ?? true, shapes: drawn.shapes } };
}

/** Read an explicit JSON tool request when a model does not use [[...]] tags. */
export function jsonToolEvent(text: string): ChatProtocolEvent | null {
  const object = objectOf(text);
  if (!object) return null;
  if (object.tool === 'web_search' || object.tool === 'websearch') return searchEvent(JSON.stringify(object));
  if (object.tool === 'whiteboard') return boardEvent(JSON.stringify(object));
  return null;
}

/**
 * Some models answer with JSON instead of tags: [{"english":"...","sinhala":"..."}],
 * or [{"action":"open"}] for the whiteboard. Read those shapes too, so the student
 * never sees raw JSON and the whiteboard still opens.
 */
function structuredReply(text: string): ChatProtocolEvent[] | null {
  const value = readJson(text.trim());
  if (!value || typeof value !== 'object') return null;
  const items: Record<string, unknown>[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object') items.push(node as Record<string, unknown>);
  };
  walk(value);
  const events: ChatProtocolEvent[] = [];
  let opened = false;
  for (const item of items) {
    if (typeof item.action === 'string') {
      const board = boardEvent(JSON.stringify(item));
      if (board) events.push(board);
      continue;
    }
    const lines = [item.english ?? item.text, item.sinhala].filter((line): line is string => typeof line === 'string').map((line) => line.trim()).filter(Boolean);
    for (const line of lines) {
      if (!opened) { events.push({ type: 'turn', role: 'teacher' }); opened = true; }
      events.push({ type: 'text', text: line });
    }
  }
  return events.length ? events : null;
}

/**
 * Reads the small, line-oriented protocol used by classroom chat. Normal role
 * tags remain compatible with the original [[teacher]] format.
 */
export function parseChatProtocol(text: string): ChatProtocolEvent[] {
  const tool = jsonToolEvent(text);
  if (tool) return [tool];
  const shaped = structuredReply(text);
  if (shaped) return shaped;
  const matches = [...text.matchAll(TOKEN)];
  if (!matches.length) {
    const answer = text.trim();
    return answer ? [{ type: 'turn', role: 'teacher' }, { type: 'text', text: answer }] : [];
  }
  const events: ChatProtocolEvent[] = [];
  let role = 'teacher';
  let opened = false;
  const textEvent = (value: string) => {
    const clean = value.trim();
    if (!clean) return;
    if (!opened) { events.push({ type: 'turn', role }); opened = true; }
    events.push({ type: 'text', text: clean });
  };
  matches.forEach((match, i) => {
    const at = match.index!;
    if (i === 0) textEvent(text.slice(0, at));
    const body = text.slice(at + match[0].length, matches[i + 1]?.index ?? text.length).trim();
    const name = match[1]?.toLowerCase();
    if (name === 'web_search' || name === 'websearch') {
      const event = searchEvent(body);
      if (event) events.push(event);
      return;
    }
    if (name === 'whiteboard') {
      const event = boardEvent(body);
      if (event) events.push(event);
      return;
    }
    role = (match[2] || 'teacher').toLowerCase().slice(0, 40);
    events.push({ type: 'turn', role });
    opened = true;
    textEvent(body);
  });
  return events;
}
