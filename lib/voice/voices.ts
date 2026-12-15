/** The Kokoro voices, and how a text is cut for them. The best ones, by the grades of the people who made the model, come first. */
const LIST = {
  a: { f: 'heart bella nicole aoede kore sarah alloy nova sky jessica river', m: 'fenrir michael puck echo eric liam onyx santa adam' },
  b: { f: 'emma isabella alice lily', m: 'george fable lewis daniel' },
} as const;
export interface Voice { id: string; name: string; accent: 'American' | 'British'; kind: 'Woman' | 'Man' }
export const VOICES: Voice[] = (['a', 'b'] as const).flatMap((accent) => (['f', 'm'] as const).flatMap((kind) => LIST[accent][kind].split(' ').map((name): Voice => ({ id: `${accent}${kind}_${name}`, name: name[0].toUpperCase() + name.slice(1), accent: accent === 'a' ? 'American' : 'British', kind: kind === 'f' ? 'Woman' : 'Man' }))));
export const BEST = 'af_heart';
const CAST: Record<string, string> = { teacher: BEST, assistant: 'am_michael', curious: 'bf_emma', joker: 'am_puck', notes: 'af_bella', thinker: 'bm_george' };
export const kokoroOf = (role?: { id: string; kokoro?: string }) => VOICES.find((v) => v.id === role?.kokoro)?.id ?? CAST[role?.id ?? ''] ?? BEST;

export const MAX_TEXT = 20_000;
/** Kokoro reads English here. Letters from other languages would come out as noise. */
export const foreign = (text: string) => /[^\P{L}\p{Script=Latin}\p{Script=Greek}]/u.test(text);

/** Cuts a text into parts. The first part is short (`join` letters), because it starts sooner, but never one word alone. The next ones are longer, because the melody of the voice is better over whole sentences. A sentence is only broken when it is longer than `max`, because the model cannot read long ones. */
export function cut(text: string, join = 110, max = 220): string[] {
  const out: string[] = [];
  let now = '';
  const put = (piece: string) => {
    if (now && now.length + piece.length + 1 > (out.length || now.length < 25 ? max : join)) { out.push(now); now = ''; }
    now = now ? `${now} ${piece}` : piece;
  };
  for (const sentence of text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…]["'”’)]?)\s+(?=\S)/)) {
    if (sentence.length <= max) { put(sentence); continue; }
    // A very long sentence is cut at a comma when it has one, else between words.
    for (const bit of sentence.split(/(?<=[,;:])\s+/)) for (const piece of bit.length <= max ? [bit] : (bit.match(new RegExp(`.{1,${max}}(?:\\s|$)|\\S{${max}}`, 'g')) ?? [])) put(piece.trim());
  }
  return [...out, now].filter((p) => /[\p{L}\p{N}]/u.test(p));
}
