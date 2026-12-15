import { HZ } from './kokoro';

/** Sound as a WAV file: exact, but big. */
export function wav(parts: Int16Array[]): Blob {
  const size = parts.reduce((n, p) => n + p.byteLength, 0);
  const head = new DataView(new ArrayBuffer(44));
  const word = (at: number, s: string) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); head.setUint32(4, 36 + size, true); word(8, 'WAVEfmt ');
  head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true);
  head.setUint32(24, HZ, true); head.setUint32(28, HZ * 2, true); head.setUint16(32, 2, true); head.setUint16(34, 16, true);
  word(36, 'data'); head.setUint32(40, size, true);
  return new Blob([head, ...(parts as Int16Array<ArrayBuffer>[])], { type: 'audio/wav' });
}
/** How long a reader waits after this ending, in seconds. */
const REST: Record<string, number> = { '.': 0.3, '!': 0.3, '?': 0.42, '…': 0.45, ':': 0.24, ';': 0.2, ',': 0.12 };
/**
 * Makes parts that were spoken alone sound like one voice: the empty time around the words goes away, each voice is equally loud,
 * and the pause after it fits the way the text ends.
 */
export function polish(pcm: Int16Array, text: string): Int16Array {
  const step = HZ / 100;
  const loud: number[] = [];
  for (let i = 0; i + step <= pcm.length; i += step) {
    let sum = 0;
    for (let k = i; k < i + step; k++) sum += pcm[k] * pcm[k];
    loud.push(Math.sqrt(sum / step));
  }
  const top = Math.max(0, ...loud);
  if (top < 200) return pcm;
  const floor = Math.max(60, top * 0.018);
  const first = loud.findIndex((v) => v > floor);
  const last = loud.findLastIndex((v) => v > floor);
  // A little is kept, so that a soft "h" or "s" is not cut.
  const from = Math.max(0, (first - 4) * step), to = Math.min(pcm.length, (last + 9) * step);
  const talk = loud.filter((v) => v > top * 0.15);
  const level = Math.sqrt(talk.reduce((n, v) => n + v * v, 0) / talk.length);
  let peak = 1;
  for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(pcm[i]));
  const gain = Math.min(2.5, 3900 / level, 31000 / peak);
  const rest = REST[text.trim().replace(/["'”’)]+$/, '').at(-1) ?? ''] ?? 0.2;
  const out = new Int16Array(to - from + Math.round(rest * HZ));
  const soft = HZ / 125;
  for (let i = from; i < to; i++) out[i - from] = pcm[i] * gain * Math.min(1, (i - from) / soft, (to - i) / soft);
  return out;
}
