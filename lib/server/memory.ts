/**
 * One student's work, kept outside the browser: a folder of JSON files, or PostgreSQL.
 * MY_SCHOOL_DATA says where. It is off when that is empty, because everyone who can open the site would share it.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { database } from './database';

export interface MemoryRow { key: string; at: number; deleted: boolean; row?: unknown }
export type MemoryChange = Omit<MemoryRow, 'row'>;
interface Memory {
  /** `store` names this copy, so a browser notices when the folder was replaced. */
  changes: (since: number) => Promise<{ store: string; rev: number; changes: MemoryChange[] }>;
  read: (keys: string[]) => Promise<MemoryRow[]>;
  /** The newest version of a row wins. */
  write: (rows: MemoryRow[]) => Promise<void>;
}
interface Index { store: string; rev: number; rows: Record<string, { rev: number; at: number; deleted: boolean }> }

function inFolder(folder: string): Memory {
  const root = path.resolve(/* turbopackIgnore: true */ folder);
  const file = (key: string) => { const [table, ...id] = key.split('/'); return path.join(root, table, `${encodeURIComponent(id.join('/'))}.json`); };
  const save = async (to: string, value: unknown) => {
    await mkdir(path.dirname(to), { recursive: true });
    // Written beside the old file and then swapped in, so a power cut cannot leave half a file.
    const part = `${to}.${randomUUID().slice(0, 8)}.part`;
    await writeFile(part, JSON.stringify(value));
    await rename(part, to);
  };
  const load = async (): Promise<Index> => {
    try { return JSON.parse(await readFile(path.join(root, 'index.json'), 'utf8')) as Index; } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      const made: Index = { store: randomUUID(), rev: 0, rows: {} };
      await save(path.join(root, 'index.json'), made);
      return made;
    }
  };
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(job: () => Promise<T>): Promise<T> => { const next = last.then(job, job); last = next.catch(() => {}); return next; };
  return {
    changes: (since) => inTurn(async () => {
      const { store, rev, rows } = await load();
      return { store, rev, changes: Object.entries(rows).filter(([, r]) => r.rev > since).map(([key, { at, deleted }]) => ({ key, at, deleted })) };
    }),
    read: async (keys) => {
      const { rows } = await inTurn(load);
      return Promise.all(keys.filter((key) => rows[key] && !rows[key].deleted).map(async (key) => ({ key, at: rows[key].at, deleted: false, row: JSON.parse(await readFile(file(key), 'utf8')) as unknown })));
    },
    write: (list) => inTurn(async () => {
      const index = await load();
      for (const { key, at, deleted, row } of list) {
        if ((index.rows[key]?.at ?? 0) > at) continue;
        if (deleted) await rm(file(key), { force: true }); else await save(file(key), row);
        index.rows[key] = { rev: ++index.rev, at, deleted };
      }
      await save(path.join(root, 'index.json'), index);
    }),
  };
}
const inDatabase: Memory = {
  changes: async (since) => {
    const db = (await database())!;
    await db.query("insert into my_school_memory (key, at, deleted, body) values ('#store', 0, false, to_jsonb($1::text)) on conflict (key) do nothing", [randomUUID()]);
    const [name, list] = await Promise.all([db.query("select body from my_school_memory where key = '#store'"), db.query("select key, rev, at, deleted from my_school_memory where rev > $1 and key <> '#store' order by rev", [since])]);
    return { store: name.rows[0].body as string, rev: Math.max(since, ...list.rows.map((r) => Number(r.rev))), changes: list.rows.map((r) => ({ key: r.key, at: Number(r.at), deleted: r.deleted })) };
  },
  read: async (keys) => (await (await database())!.query('select key, at, body from my_school_memory where key = any($1) and not deleted', [keys])).rows.map((r) => ({ key: r.key, at: Number(r.at), deleted: false, row: r.body as unknown })),
  write: async (list) => {
    const db = (await database())!;
    for (const { key, at, deleted, row } of list) await db.query("insert into my_school_memory (key, at, deleted, body) values ($1, $2, $3, $4) on conflict (key) do update set rev = nextval(pg_get_serial_sequence('my_school_memory', 'rev')), at = $2, deleted = $3, body = $4 where my_school_memory.at <= $2", [key, at, deleted, deleted ? null : JSON.stringify(row)]);
  },
};
export const memoryKind = (): 'folder' | 'database' | null => {
  const where = process.env.MY_SCHOOL_DATA?.trim();
  if (!where) return null;
  if (where === 'database') return process.env.DATABASE_URL ? 'database' : null;
  // A cloud host such as Vercel has no folder that stays.
  return process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME ? null : 'folder';
};
let folder: { at: string; memory: Memory } | null = null;
export function memory(): Memory | null {
  const kind = memoryKind();
  if (kind !== 'folder') return kind ? inDatabase : null;
  const at = process.env.MY_SCHOOL_DATA!.trim();
  return (folder = folder?.at === at ? folder : { at, memory: inFolder(at) }).memory;
}
