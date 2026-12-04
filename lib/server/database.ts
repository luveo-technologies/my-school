import type { Pool } from 'pg';

let pool: Promise<Pool> | null = null;
/** One connection pool for everything that uses DATABASE_URL, or null when it is not set. */
export function database(): Promise<Pool> | null {
  if (!process.env.DATABASE_URL) return null;
  pool ??= import('pg').then(async ({ default: pg }) => {
    const made = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    await made.query('create table if not exists my_school_courses (id text primary key, title text not null, body jsonb not null, updated_at bigint not null)');
    await made.query('create table if not exists my_school_memory (key text primary key, rev bigserial, at bigint not null, deleted boolean not null, body jsonb)');
    return made;
  }).catch((error: unknown) => {
    pool = null;
    throw error;
  });
  return pool;
}
