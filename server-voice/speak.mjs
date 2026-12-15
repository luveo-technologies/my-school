/** Kokoro on the server, in its own process, so that a page never waits for speech. `lib/server/voice.ts` starts and stops it. */
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ort from 'onnxruntime-node';
import { phonemize } from 'phonemizer';
import { createMp3Encoder } from 'wasm-media-encoders';
import { sounds } from './sounds.mjs';

const FILES = fileURLToPath(new URL('files', import.meta.url));
const HZ = 24_000;
// Pages go first when the computer is busy.
try { os.setPriority(10); } catch { /* Not allowed on some hosts. */ }

const [model, tokens, encoder] = await Promise.all([
  ort.InferenceSession.create(path.join(FILES, 'model.onnx'), { intraOpNumThreads: Math.min(4, os.availableParallelism()) }),
  readFile(path.join(FILES, 'tokenizer.json'), 'utf8').then((t) => JSON.parse(t).model.vocab),
  createMp3Encoder(),
]);
const styles = new Map();
async function styleOf(voice) {
  if (!styles.has(voice)) { const b = await readFile(path.join(FILES, 'voices', `${voice}.bin`)); styles.set(voice, new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); }
  return styles.get(voice);
}
function mp3(sound) {
  encoder.configure({ sampleRate: HZ, channels: 1, bitrate: 96 });
  const body = Buffer.from(encoder.encode([sound]));
  return Buffer.concat([body, Buffer.from(encoder.finalize())]);
}
async function say({ id, text, voice, speed }) {
  try {
    const ids = [...(await sounds(text, voice[0] === 'b', phonemize))].map((c) => tokens[c]).filter((n) => n !== undefined).slice(0, 510);
    const style = (await styleOf(voice)).slice(Math.min(ids.length, 509) * 256, Math.min(ids.length, 509) * 256 + 256);
    const { waveform } = await model.run({
      input_ids: new ort.Tensor('int64', BigInt64Array.from([0, ...ids, 0], BigInt), [1, ids.length + 2]),
      style: new ort.Tensor('float32', style, [1, 256]),
      speed: new ort.Tensor('float32', [speed], [1]),
    });
    process.send({ id, mp3: mp3(waveform.data), samples: waveform.data.length });
  } catch (error) {
    process.send({ id, why: String(error?.message ?? error) });
  }
}
let last = Promise.resolve();
process.on('message', (job) => { last = last.then(() => say(job)); });
process.on('disconnect', () => process.exit());
process.send({ ready: true });
