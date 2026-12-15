'use client';
/**
 * Gets speech in the free voice, one part at a time, and keeps what was made so that it starts at once the next time.
 * The server makes it when it has the voice: there is nothing to download, and it is faster than most devices.
 * Without internet, or on a server without the voice, the voice worker makes it here.
 */
import { create } from 'zustand';
import { useServer } from '@/lib/api';
import { useSettings } from '@/stores/settings';
import { kokoroOf } from './voices';

export const DOWNLOAD_MB = 100;
export const HZ = 24_000;
const MODEL = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/onnx/model_quantized.onnx';
const LINES = 'voice-lines';
const ALL = ['voice-engine', 'transformers-cache', 'kokoro-voices', LINES];
/** About three lessons, or 70 MB. */
const KEEP = 300;
const REST_MS = 5 * 60_000;

interface Store {
  /** `none`: not downloaded. `stored`: on this device but asleep. */
  state: 'unknown' | 'none' | 'loading' | 'stored' | 'ready' | 'broken';
  part: number;
  why: string;
  /** Seconds of work for one second of speech. */
  pace: number | null;
  /** A line is needed now and is still being made. */
  waiting: boolean;
  /** The browser had no space to keep the download. */
  temporary: boolean;
}
export const useKokoro = create<Store>()(() => ({ state: 'unknown', part: 0, why: '', pace: null, waiting: false, temporary: false }));
const set = useKokoro.setState;
const state = () => useKokoro.getState().state;
export const canKokoro = () => typeof Worker !== 'undefined' && typeof caches !== 'undefined' && !!globalThis.crypto?.subtle;

/** After a line that did not come, the server is left alone for half a minute. */
let lost = -Infinity;
const onServer = () => !!useServer.getState().status?.voice && navigator.onLine && performance.now() - lost > 30_000;
/** True when there is a voice to hear, here or on the server. For buttons and texts. */
export const useVoiceReady = () => { const server = useServer((s) => !!s.status?.voice); const kept = useKokoro((s) => s.state === 'stored' || s.state === 'ready'); return server || kept; };

type Engine = 'browser' | 'kokoro' | 'cloud';
const engine = (s: { voiceEngine: Engine; voicePicked?: boolean }, server: boolean): Engine => (s.voiceEngine === 'browser' && !s.voicePicked && server ? 'kokoro' : s.voiceEngine);
/** Which voice reads now. */
export const engineNow = () => engine(useSettings.getState(), !!useServer.getState().status?.voice);
export const useEngine = () => { const server = useServer((s) => !!s.status?.voice); return useSettings((s) => engine(s, server)); };

/** True when the voice can be used without a new download. A big download only ever starts when the student asks for it. */
export async function hasKokoro(): Promise<boolean> {
  if (state() === 'unknown') {
    here = await isStored();
    if (state() === 'unknown') set({ state: here ? 'stored' : 'none' });
  }
  if (useServer.getState().status === null && navigator.onLine) await useServer.getState().load();
  return onServer() || here;
}
let here = false;
const isStored = async () => canKokoro() && !!(await caches.match(MODEL).catch(() => undefined));

interface Job { key: string; text: string; voice: string; speed: number; ok: (pcm: Int16Array) => void; bad: (error: Error) => void }
let worker: Worker | null = null;
let awake: Promise<Worker> | null = null;
let queue: Job[] = [];
let running: Job | null = null;
/** Parts someone is waiting for. They go before parts that are made ahead. */
const wanted = new Set<string>();
const made = new Map<string, Promise<Int16Array>>();
let sleep: ReturnType<typeof setTimeout> | undefined;

function stop(why: string) {
  clearTimeout(sleep);
  worker?.terminate();
  worker = awake = null;
  const all = [...(running ? [running] : []), ...queue];
  running = null;
  queue = [];
  all.forEach((j) => j.bad(new Error(why)));
}
function hear(w: Worker, ok: (w: Worker) => void, bad: (error: Error) => void) {
  const broken = (why: string) => { set({ state: 'broken', why }); bad(new Error(why)); stop(why); };
  w.onerror = (e) => { if (worker === w) broken(e.message || 'The voice stopped.'); };
  w.onmessage = ({ data }: MessageEvent<{ type: string; id: string; part: number; why: string; pcm: Int16Array; took: number }>) => {
    if (worker !== w) return;
    if (data.type === 'progress' && !here) set({ part: data.part });
    if (data.type === 'ready') { here = true; set({ state: 'ready', part: 1 }); ok(w); void isStored().then((kept) => set({ temporary: !kept })); }
    if (data.type === 'broken') broken(data.why);
    if (!running || data.id !== running.key) return;
    if (data.type === 'said') finish(running, data.pcm, data.took);
    else finish(running, new Error(data.why));
  };
}
function finish(job: Job, result: Int16Array | Error, took = 0) {
  // The page may have moved on while this was made.
  if (running !== job) return;
  running = null;
  if (result instanceof Error) job.bad(result);
  else {
    const now = took / Math.max(0.2, result.length / HZ);
    set((s) => ({ pace: s.pace === null ? now : s.pace * 0.6 + now * 0.4 }));
    job.ok(result);
    void store(job.key, result);
  }
  next();
}
/** An MP3 decoder puts this many empty samples in front of the sound. */
const LEAD = 1105;
async function askServer(job: Job): Promise<Int16Array> {
  const r = await fetch('/api/voice', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: job.text, voice: job.voice, speed: job.speed }), signal: AbortSignal.timeout(60_000) });
  if (r.status === 401) useServer.setState({ askCode: true });
  if (!r.ok) throw new Error('The voice stopped.');
  const samples = Number(r.headers.get('x-samples'));
  const all = (await new OfflineAudioContext(1, 1, HZ).decodeAudioData(await r.arrayBuffer())).getChannelData(0);
  return Int16Array.from(all.length >= LEAD + samples ? all.subarray(LEAD, LEAD + samples) : all, (v) => Math.max(-1, Math.min(1, v)) * 32767);
}
/** Starts the model on this device. The first time, this downloads it. */
export function wake(): Promise<Worker> {
  clearTimeout(sleep);
  return (awake ??= new Promise<Worker>((ok, bad) => {
    // Nothing is downloaded when the voice is here already, so then it only starts.
    set({ state: 'loading', part: here ? 1 : 0, why: '' });
    worker = new Worker('/voice-worker.js', { type: 'module' });
    hear(worker, ok, bad);
    worker.postMessage({ type: 'load', voices: [...new Set(useSettings.getState().roles.map(kokoroOf))] });
  }));
}
function next() {
  if (running) return;
  if (!queue.length) {
    // The model takes about 300 MB of memory, so it goes to sleep when nobody needs it.
    clearTimeout(sleep);
    sleep = setTimeout(() => { if (worker && !running && state() === 'ready' && !useKokoro.getState().temporary) { stop(''); set({ state: 'unknown' }); void hasKokoro(); } }, REST_MS);
    return;
  }
  const at = queue.findIndex((j) => wanted.has(j.key));
  const job = (running = queue.splice(Math.max(0, at), 1)[0]);
  if (!onServer()) return onDevice(job);
  const from = performance.now();
  askServer(job).then((pcm) => finish(job, pcm, (performance.now() - from) / 1000), () => {
    lost = performance.now();
    if (running === job) onDevice(job);
  });
}
function onDevice(job: Job) {
  if (!here && !awake) return finish(job, new Error('The voice stopped.'));
  wake().then((w) => w.postMessage({ type: 'say', id: job.key, text: job.text, voice: job.voice, speed: job.speed }), () => {});
}
/** Keeps the voice on this device too, for use without internet. */
export async function keepKokoro(): Promise<void> {
  await wake();
  next();
}

const address = (key: string) => `https://voice.my-school/?${encodeURIComponent(key)}`;
async function store(key: string, pcm: Int16Array) {
  try {
    const cache = await caches.open(LINES);
    await cache.put(address(key), new Response(pcm.slice().buffer));
    const all = await cache.keys();
    await Promise.all(all.slice(0, Math.max(0, all.length - KEEP)).map((k) => cache.delete(k)));
  } catch { /* A full disk only means that the line is made again next time. */ }
}
const stored = async (key: string) => { const r = await caches.open(LINES).then((c) => c.match(address(key))).catch(() => undefined); return r && new Int16Array(await r.arrayBuffer()); };

/** The sound of one part. `ahead` is for lines that come later in the lesson. */
export function sound(text: string, voice: string, speed = 1, ahead = false): Promise<Int16Array> {
  const key = `${voice}|${speed}|${text}`;
  if (!ahead) wanted.add(key);
  const had = made.get(key);
  if (had) return had;
  const p = stored(key).then((pcm) => pcm ?? new Promise<Int16Array>((ok, bad) => { queue.push({ key, text, voice, speed, ok, bad }); next(); }));
  made.set(key, p);
  if (made.size > 80) made.delete(made.keys().next().value!);
  void p.catch(() => made.delete(key)).finally(() => wanted.delete(key));
  return p;
}
/** Makes these parts while something else is playing. What was asked before and is not needed any more is dropped. */
export function soundAhead(parts: { text: string; voice: string; speed: number }[]) {
  const need = new Set(parts.map((p) => `${p.voice}|${p.speed}|${p.text}`));
  const drop = queue.filter((j) => !need.has(j.key) && !wanted.has(j.key));
  queue = queue.filter((j) => !drop.includes(j));
  drop.forEach((j) => j.bad(new Error('')));
  parts.forEach((p) => void sound(p.text, p.voice, p.speed, true).catch(() => {}));
}
export async function removeKokoro() {
  stop('');
  here = false;
  made.clear();
  await Promise.all(ALL.map((c) => caches.delete(c)));
  set({ state: 'none', part: 0, pace: null, waiting: false, temporary: false });
}
