import 'server-only';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { chmod, mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Keys typed in Settings can outlive a browser profile when the server has a
 * persistent data folder. This file is deliberately outside the synced rows:
 * the memory API must never expose it to another browser.
 */
export const KEY_SERVICES = ['text', 'tts', 'stt', 'image', 'search', 'docs'] as const;
export const KEY_PROVIDERS = ['gemini', 'openai', 'inferway'] as const;
export type KeyService = (typeof KEY_SERVICES)[number];
export type KeyProvider = (typeof KEY_PROVIDERS)[number];

const target = () => {
  const where = process.env.MY_SCHOOL_DATA?.trim();
  // Cloud functions do not have a folder that survives a restart. A database
  // is handled by the normal memory store, not by this small private file.
  if (!where || where === 'database' || process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) return null;
  return path.resolve(where, 'private', 'ai-keys.json');
};

function read(): Record<string, string> {
  const file = target();
  if (!file) return {};
  try {
    const value = JSON.parse(readFileSync(file, 'utf8')) as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && !!entry[1]));
  } catch {
    // A missing or damaged private file must not make the built-in tutor fail.
    return {};
  }
}

/** The value is for server-side provider calls only; never return it from an API. */
export function savedKey(name: string): string {
  return read()[name] ?? '';
}

/** Only names are safe to send to the browser, for example text:inferway. */
export function savedKeyNames(): string[] {
  return Object.keys(read()).sort();
}

let queue: Promise<unknown> = Promise.resolve();
/** Serialize writes so two Settings cards cannot overwrite each other's keys. */
export function saveKey(name: string, value: string): Promise<void> {
  const job = queue.then(async () => {
    const file = target();
    if (!file) throw new Error('This server does not have persistent key storage.');
    const next = read();
    if (value) next[name] = value; else delete next[name];
    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    await chmod(path.dirname(file), 0o700);
    const part = `${file}.${randomUUID()}.part`;
    await writeFile(part, JSON.stringify(next), { mode: 0o600 });
    await rename(part, file);
    await chmod(file, 0o600);
  });
  queue = job.catch(() => {});
  return job;
}
