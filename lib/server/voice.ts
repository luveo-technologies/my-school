import 'server-only';
import { fork, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

/**
 * The free voice on the server. The model is already here (`pnpm voice` gets it), so a student downloads nothing.
 * It runs in its own process (`server-voice/speak.mjs`), which starts with the first line and ends after five quiet minutes.
 */
export interface Speech { mp3: Buffer; samples: number }
interface Job { ok: (speech: Speech) => void; bad: (error: Error) => void }
interface Voice { child: ChildProcess | null; jobs: Map<number, Job>; count: number; faults: number; rest?: ReturnType<typeof setTimeout> }
/** Kept outside the module, so that a change in the code while developing does not start a second one. */
const held = globalThis as unknown as { mySchoolVoice?: Voice };
const voice: Voice = (held.mySchoolVoice ??= { child: null, jobs: new Map(), count: 0, faults: 0 });

const HOME = path.join(/* turbopackIgnore: true */ process.cwd(), 'server-voice');
const REST_MS = 5 * 60_000;
const LATE_MS = 60_000;
const BUSY = 12;
/** False when the files are not here, or when this computer cannot run the engine. Then the browser makes the voice. */
export const hasVoice = () => voice.faults < 3 && existsSync(/* turbopackIgnore: true */ path.join(HOME, 'files', 'model.onnx'));

function start(): ChildProcess {
  // It gets no keys and no other settings of this site.
  const child = fork(/* turbopackIgnore: true */ path.join(HOME, 'speak.mjs'), [], { env: { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH, SystemRoot: process.env.SystemRoot }, execArgv: [], serialization: 'advanced', stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  const ended = () => {
    if (voice.child !== child) return;
    voice.child = null;
    if (voice.jobs.size) voice.faults++;
    for (const job of voice.jobs.values()) job.bad(new Error('The voice stopped.'));
    voice.jobs.clear();
  };
  child.on('exit', ended);
  child.on('error', ended);
  child.on('message', (m: { id?: number; why?: string } & Partial<Speech>) => {
    const job = m.id === undefined ? undefined : voice.jobs.get(m.id);
    if (!job) return;
    voice.jobs.delete(m.id!);
    if (m.mp3 && m.samples) { voice.faults = 0; job.ok({ mp3: Buffer.from(m.mp3), samples: m.samples }); } else job.bad(new Error(m.why ?? 'The voice stopped.'));
    clearTimeout(voice.rest);
    // The model takes about 500 MB of memory, so it does not stay for nobody.
    if (!voice.jobs.size) { voice.rest = setTimeout(() => { if (!voice.jobs.size) child.kill(); }, REST_MS); voice.rest.unref(); }
  });
  return child;
}
export function say(text: string, who: string, speed: number): Promise<Speech> {
  if (voice.jobs.size >= BUSY) return Promise.reject(new Error('The voice is busy. Try again soon.'));
  clearTimeout(voice.rest);
  const child = (voice.child ??= start());
  const id = ++voice.count;
  return new Promise<Speech>((ok, bad) => {
    const late = setTimeout(() => child.kill(), LATE_MS);
    voice.jobs.set(id, { ok: (s) => { clearTimeout(late); ok(s); }, bad: (e) => { clearTimeout(late); bad(e); } });
    child.send({ id, text, voice: who, speed }, () => {});
  });
}
