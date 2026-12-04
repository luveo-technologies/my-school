'use client';
/**
 * Keeps a second copy of the student's work on the server, when the server has a place for it.
 * The browser copy is always the one in use, so everything still works without the internet.
 */
import { create } from 'zustand';
import { useServer } from '@/lib/api';
import { db } from './db';
import { SYNCED, type Synced } from './tables';

interface Change { key: string; at: number; deleted: boolean }
interface State { on: boolean; busy: boolean; savedAt: number | null; error: string }
export const useSync = create<State>()(() => ({ on: false, busy: false, savedAt: null, error: '' }));
/** Called after rows came in from the server, so the screens can read them. */
let arrived: () => unknown = () => {};
/** Rows being written by the sync itself. They are not new work. */
const applying = new Set<string>();
const split = (key: string) => { const i = key.indexOf('/'); return [key.slice(0, i) as Synced, key.slice(i + 1)] as const; };
const timeOf = (row: object): number => { const r = row as Record<string, unknown>; return Number(r.updatedAt ?? r.savedAt ?? r.at ?? r.createdAt) || 1; };
const LIMIT = 8_000_000;

let timer = 0;
const soon = (ms = 1500) => { clearTimeout(timer); timer = window.setTimeout(() => void sync(), ms); };
let watching = false;
function watch() {
  if (watching) return;
  watching = true;
  const note = (table: Synced, id: unknown, deleted: boolean, tx: { on: (e: 'complete', f: () => void) => void }) => {
    const key = `${table}/${String(id)}`;
    if (applying.has(key)) return;
    tx.on('complete', () => void db.changes.put({ id: key, at: Date.now(), deleted }).then(() => soon()));
  };
  for (const table of SYNCED) {
    db.table(table).hook('creating', (id, _row, tx) => note(table, id, false, tx));
    db.table(table).hook('updating', (_change, id, _row, tx) => note(table, id, false, tx));
    db.table(table).hook('deleting', (id, _row, tx) => note(table, id, true, tx));
  }
}
async function call<T>(body?: object, since = 0): Promise<T> {
  const r = await fetch(body ? '/api/memory' : `/api/memory?since=${since}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? 'The server did not answer.');
  return (await r.json()) as T;
}
async function apply(rows: (Change & { row?: object })[]) {
  for (const { key, deleted, row } of rows) {
    const [table, id] = split(key);
    applying.add(key);
    try { if (deleted) await db.table(table).delete(id); else await db.table(table).put(row); } finally { applying.delete(key); }
  }
}
let again = false;
async function sync(): Promise<void> {
  const { on, busy } = useSync.getState();
  if (!on || !navigator.onLine) return;
  if (busy) { again = true; return; }
  useSync.setState({ busy: true });
  try {
    const saved = await db.meta.get('sync');
    let { known, store, rev } = saved ?? { known: {} as Record<string, number>, store: '', rev: 0 };
    let list = await call<{ store: string; rev: number; changes: Change[] }>(undefined, rev);
    if (list.store !== store) {
      // A new or replaced copy on the server: compare everything and send what it does not have.
      if (rev) list = await call(undefined, 0);
      known = {}; store = list.store;
      for (const table of SYNCED) for (const row of (await db.table(table).toArray()) as { id: string }[]) {
        const key = `${table}/${row.id}`;
        if (!(await db.changes.get(key))) await db.changes.put({ id: key, at: timeOf(row), deleted: false });
      }
    }
    const mine = new Map((await db.changes.toArray()).map((c) => [c.id, c]));
    const wanted = list.changes.filter((c) => known[c.key] !== c.at && (mine.get(c.key)?.at ?? 0) < c.at);
    await apply(wanted.filter((c) => c.deleted));
    const keys = wanted.filter((c) => !c.deleted).map((c) => c.key);
    for (let i = 0; i < keys.length; i += 20) await apply((await call<{ rows: (Change & { row: object })[] }>({ read: keys.slice(i, i + 20) })).rows);
    for (const c of wanted) { known[c.key] = c.at; await db.changes.delete(c.key); mine.delete(c.key); }
    if (wanted.length) await arrived();
    rev = list.rev;

    let batch: (Change & { row?: object })[] = [];
    let size = 0;
    const send = async () => {
      if (!batch.length) return;
      await call({ write: batch });
      for (const { key, at } of batch) { known[key] = at; if ((await db.changes.get(key))?.at === at) await db.changes.delete(key); }
      batch = []; size = 0;
    };
    for (const { id: key, at, deleted } of mine.values()) {
      const [table, id] = split(key);
      const row = deleted ? undefined : ((await db.table(table).get(id)) as object | undefined);
      const length = row ? JSON.stringify(row).length : 0;
      // Very large files stay in this browser. A row that is gone again needs no copy.
      if ((!deleted && !row) || length > LIMIT) { await db.changes.delete(key); continue; }
      if (size + length > LIMIT || batch.length >= 100) await send();
      batch.push({ key, at, deleted, row }); size += length;
    }
    await send();
    await db.meta.put({ id: 'sync', store, rev, known });
    useSync.setState({ savedAt: Date.now(), error: '' });
  } catch (error) {
    useSync.setState({ error: error instanceof Error ? error.message : 'The server did not answer.' });
  }
  useSync.setState({ busy: false });
  if (again) { again = false; soon(200); }
}
/** Starts watching for changes. Sends them only when the server says it has a place for them. */
export function startSync(onArrived: () => unknown): () => void {
  arrived = onArrived;
  watch();
  const look = () => { const on = !!useServer.getState().status?.memory && !useServer.getState().status?.locked; if (on !== useSync.getState().on) { useSync.setState({ on }); if (on) soon(0); } };
  look();
  const stop = useServer.subscribe(look);
  const back = () => { if (document.visibilityState === 'visible') soon(0); };
  addEventListener('online', back);
  document.addEventListener('visibilitychange', back);
  return () => { stop(); removeEventListener('online', back); document.removeEventListener('visibilitychange', back); };
}

/** Everything the student made, in one file. It works on any computer and without a server. */
export async function backup(): Promise<Blob> {
  const tables = Object.fromEntries(await Promise.all(SYNCED.map(async (t) => [t, await db.table(t).toArray()] as const)));
  return new Blob([JSON.stringify({ format: 'my-school-backup', version: 1, savedAt: Date.now(), tables })], { type: 'application/json' });
}
export async function restore(file: File): Promise<number> {
  const data = JSON.parse(await file.text().catch(() => 'null')) as { format?: string; tables?: Record<string, unknown> } | null;
  if (data?.format !== 'my-school-backup' || !data.tables) throw new Error('That is not a My School backup file.');
  let n = 0;
  for (const table of SYNCED) {
    const rows = data.tables[table];
    if (!Array.isArray(rows)) continue;
    const good = rows.filter((r): r is { id: string } => typeof (r as { id?: unknown } | null)?.id === 'string');
    await db.table(table).bulkPut(good);
    n += good.length;
  }
  await arrived();
  return n;
}
