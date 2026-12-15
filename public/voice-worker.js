/**
 * Kokoro, an open voice model (Apache 2.0), running on this device in its own thread.
 * The code is downloaded once, checked against the exact copy this app was tested with, and kept for use without internet.
 */
const CACHE = 'voice-engine';
const VOICES = 'kokoro-voices';
const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const ENGINE = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/ort-wasm-simd-threaded.jsep';
const PARTS = {
  kokoro: ['https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js', 'text/javascript', '6067712fe4c43cdb36c762f860a5ab8d96ea1d9c8882466438eb9f3d0d20be8f'],
  mjs: [`${ENGINE}.mjs`, 'text/javascript', '08fb86ec433c78bfb032c5d84a68b8e8e5a8d81268fa39e24314179a5767a5b9'],
  wasm: [`${ENGINE}.wasm`, 'application/wasm', 'c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39'],
};
const keep = (cache, url, response) => cache.put(url, response).catch(() => {});

/** The engine is a quarter of the download, so it counts too. Sizes after unpacking, because servers may send files packed. */
const TOTAL = 2_135_146 + 44_484 + 21_596_019 + 92_361_116;
const got = {};
let told = 0;
function count(name, bytes) {
  got[name] = bytes;
  const part = Math.min(1, Object.values(got).reduce((a, b) => a + b, 0) / TOTAL);
  if (part - told < 0.004 && part < 1) return;
  told = part;
  postMessage({ type: 'progress', part });
}
async function read(answer, name) {
  const pieces = [];
  let size = 0;
  for (const reader = answer.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    pieces.push(value);
    count(name, (size += value.length));
  }
  return new Blob(pieces).arrayBuffer();
}

async function part([url, type, sum]) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(url);
  const answer = kept ?? (await fetch(url));
  if (!answer.ok) throw new Error('The voice could not be downloaded.');
  const bytes = await read(answer, url);
  const found = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (found !== sum) {
    await cache.delete(url);
    throw new Error('The voice could not be downloaded.');
  }
  if (!kept) await keep(cache, url, new Response(bytes, { headers: { 'content-type': type } }));
  return URL.createObjectURL(new Blob([bytes], { type }));
}
/** Voices are half a megabyte each. The ones the class uses are kept too, so lessons can speak without internet. */
async function voices(ids) {
  const cache = await caches.open(VOICES);
  await Promise.all(ids.map(async (id) => {
    const url = `https://huggingface.co/${MODEL}/resolve/main/voices/${id}.bin`;
    if (await cache.match(url)) return;
    const r = await fetch(url).catch(() => null);
    if (r?.ok) await keep(cache, url, r);
  }));
}

// The engine works with half of the processor cores, so on a computer with two it would use one. With both, a line is ready about a quarter sooner.
if (navigator.hardwareConcurrency === 2) Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 });

let tts = null;
async function load(ids) {
  const [kokoro, mjs, wasm] = await Promise.all([part(PARTS.kokoro), part(PARTS.mjs), part(PARTS.wasm), voices(ids)]);
  const { KokoroTTS, env } = await import(kokoro);
  env.wasmPaths = { mjs, wasm };
  return KokoroTTS.from_pretrained(MODEL, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (p) => { if (p.status === 'progress' && p.file.endsWith('.onnx')) count('model', p.loaded); },
  });
}
/** The model stops at about 500 sounds, so the page sends one or two sentences at a time. */
async function say({ id, text, voice, speed }) {
  const from = performance.now();
  const { audio } = await (await tts).generate(text, { voice, speed });
  const pcm = new Int16Array(audio.length);
  for (let i = 0; i < audio.length; i++) pcm[i] = Math.max(-1, Math.min(1, audio[i])) * 32767;
  postMessage({ type: 'said', id, pcm, took: (performance.now() - from) / 1000 }, [pcm.buffer]);
}

onmessage = async ({ data }) => {
  if (data.type === 'load') {
    tts = load(data.voices);
    await tts.then(() => postMessage({ type: 'ready' }), (error) => postMessage({ type: 'broken', why: error instanceof TypeError ? 'The voice could not be downloaded.' : String(error?.message ?? error) }));
  } else await say(data).catch((error) => postMessage({ type: 'failed', id: data.id, why: String(error?.message ?? error) }));
};
