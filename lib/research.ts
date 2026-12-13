'use client';
/** Research Mode. Nothing is recorded unless it is on, a code is set, and consent was given. */
import type { Envelope, ErrorType, ResearchEvent, TopicId, VerifyStatus } from '@/types';
import { db, newId, type TutorOutput } from '@/lib/storage/db';
import { useSettings } from '@/stores/settings';
import { tierNow } from '@/lib/api';

export const CODE = /^S(0[1-9]|[1-9]\d)$/;
const active = () => {
  const { research } = useSettings.getState();
  return research.on && research.consentAt && CODE.test(research.code) ? research : null;
};

export interface Log {
  tool: string;
  action: string;
  topic?: TopicId;
  hintLevel?: number;
  retries?: number;
  seconds?: number;
  errorType?: ErrorType;
  verification?: VerifyStatus;
  answerCheck?: 'done' | 'skipped';
  note?: string;
}
export function log(e: Log): void {
  const research = active();
  if (!research) return;
  const { locale, pace } = useSettings.getState();
  void db.events.put({
    id: newId('e'), at: Date.now(), studentCode: research.code, tool: e.tool, action: e.action, tier: tierNow(), topic: e.topic ?? '',
    hintLevel: e.hintLevel ?? '', retries: e.retries ?? '', seconds: e.seconds === undefined ? '' : Math.round(e.seconds),
    errorType: e.errorType ?? '', verification: e.verification ?? '', answerCheck: e.answerCheck ?? '', locale, pace,
    note: research.shareText ? (e.note ?? '').slice(0, 600) : '',
  });
}
/** Keeps what the tutor said, so teachers can rate it later without knowing which mode made it. */
export function logOutput(tool: string, topic: TopicId, question: string, output: string, reply: Pick<Envelope<unknown>, 'engine'>): void {
  const research = active();
  if (!research) return;
  void db.outputs.put({ id: newId('o'), at: Date.now(), studentCode: research.code, tier: tierNow(), engine: reply.engine, topic, tool, question: research.shareText ? question.slice(0, 1500) : '', output: output.slice(0, 4000) });
}

export const EVENT_COLUMNS = ['id', 'at', 'studentCode', 'tool', 'action', 'tier', 'topic', 'hintLevel', 'retries', 'seconds', 'errorType', 'verification', 'answerCheck', 'locale', 'pace', 'note'] as const;
/** Cells that start like a formula get a quote, so a spreadsheet never runs them. */
const cell = (v: unknown) => {
  const t = String(v ?? '');
  const safe = /^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t) ? `'${t}` : t;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export const eventsToCsv = (events: ResearchEvent[]) =>
  [EVENT_COLUMNS.join(','), ...events.map((e) => EVENT_COLUMNS.map((c) => cell(c === 'at' ? new Date(e.at).toISOString() : e[c])).join(','))].join('\r\n');

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]];
  let value = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { value += '"'; i++; } else if (c === '"') quoted = false;
      else value += c;
    } else if (c === '"') quoted = true;
    else if (c === ',' || c === '\n') { rows.at(-1)!.push(value); value = ''; if (c === '\n') rows.push([]); } else if (c !== '\r') value += c;
  }
  if (value || rows.at(-1)!.length) rows.at(-1)!.push(value);
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries((head ?? []).map((h, i) => [h.trim(), r[i] ?? ''])));
}

/** Two files: what raters see (no tier, no engine, random order) and the key that links it back. */
export function blindPack(outputs: TutorOutput[], random: () => number = Math.random) {
  const code = () => Array.from({ length: 8 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(random() * 31)]).join('');
  const used = new Set<string>();
  const rows = outputs.map((o) => {
    let id = code();
    while (used.has(id)) id = code();
    used.add(id);
    return { id, o };
  });
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  return {
    pack: { app: 'My School', kind: 'blind-rating-pack', instructions: 'Rate each item from 1 to 5 for: correct, clear, helpful for a Grade 9 student. Do not look at the key file until every item is rated.', items: rows.map(({ id, o }) => ({ id, topic: o.topic, tool: o.tool, question: o.question || '(not shared by the student)', tutor: o.output, ratings: { correct: null, clear: null, helpful: null } })) },
    key: { app: 'My School', kind: 'blind-rating-key', items: rows.map(({ id, o }) => ({ id, outputId: o.id, studentCode: o.studentCode, tier: o.tier, engine: o.engine, at: new Date(o.at).toISOString() })) },
  };
}
export async function deleteStudent(code: string): Promise<number> {
  const counts = await Promise.all([db.events.where('studentCode').equals(code).delete(), db.outputs.where('studentCode').equals(code).delete(), db.mistakes.where('studentCode').equals(code).delete(), db.review.where('studentCode').equals(code).delete()]);
  return counts.reduce((a, b) => a + b, 0);
}
