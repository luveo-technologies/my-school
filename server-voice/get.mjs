/** Gets the free voice for the server: `pnpm voice`. About 107 MB, once. Files that are here and right are kept. */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FROM = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231';
const TO = fileURLToPath(new URL('files', import.meta.url));
const VOICES = 'af_heart af_bella af_nicole af_aoede af_kore af_sarah af_alloy af_nova af_sky af_jessica af_river am_fenrir am_michael am_puck am_echo am_eric am_liam am_onyx am_santa am_adam bf_emma bf_isabella bf_alice bf_lily bm_george bm_fable bm_lewis bm_daniel'.split(' ');
const sum = (bytes) => createHash('sha256').update(bytes).digest('hex');
const FILES = [
  ['onnx/model_quantized.onnx', 'model.onnx', (b) => sum(b) === 'fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478'],
  ['tokenizer.json', 'tokenizer.json', (b) => sum(b) === '77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34'],
  ...VOICES.map((v) => [`voices/${v}.bin`, `voices/${v}.bin`, (b) => b.length === 522_240]),
];
await mkdir(path.join(TO, 'voices'), { recursive: true });
for (const [from, to, right] of FILES) {
  const file = path.join(TO, to);
  const had = await readFile(file).catch(() => null);
  if (had && right(had)) continue;
  process.stdout.write(`${to} ... `);
  const r = await fetch(`${FROM}/${from}`);
  const bytes = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
  if (!bytes || !right(bytes)) { console.error('could not be downloaded. Try again.'); process.exit(1); }
  // A half-written file would look like a voice that is here.
  await writeFile(`${file}.part`, bytes);
  await rename(`${file}.part`, file);
  console.log('ok');
}
console.log('The free voice is here. Restart My School.');
