/** Turns the list a provider sends into the models a student can choose for one kind of work. */
export type ModelKind = 'text' | 'image' | 'tts' | 'stt';
export interface ModelInfo {
  id: string;
  /** Dollars for a million tokens, read and written. Only some providers say this. */
  price?: [number, number];
}
/** Settings looks for these words to know that the key is wrong, and not the internet. */
export const KEY_REFUSED = 'The AI service did not accept this key. Copy it again and save it.';
/** What providers send. Every field can be missing. */
export interface RawModel {
  id?: string;
  name?: string;
  created?: number;
  supports_chat_completions?: boolean;
  supportedActions?: string[];
  pricing?: Record<string, unknown>;
  effective_pricing?: Record<string, unknown>;
  architecture?: { output_modalities?: string[] };
}

const IMAGE = /image|dall-e|imagen|flux|stable-diffusion|sdxl/i;
const TTS = /(^|[-/])tts|text-to-speech|speech-(?!to)/i;
const STT = /transcribe|whisper|speech-to-text|(^|[-/])stt/i;
const NO_TEXT = /embed|moderation|realtime|(^|[-/])audio|live|sora|veo|lyria|video|rerank|guard|robotics|computer-use|babbage|davinci|-instruct-0914|aqa/i;

function fits(m: RawModel, id: string, kind: ModelKind, gemini: boolean): boolean {
  if (gemini && m.supportedActions && !m.supportedActions.includes('generateContent')) return false;
  if (kind === 'image') return IMAGE.test(id) || !!m.architecture?.output_modalities?.includes('image');
  if (kind === 'tts') return TTS.test(id);
  // Gemini writes down speech with its text models.
  if (kind === 'stt' && !gemini) return STT.test(id);
  if (m.supports_chat_completions === false || (m.architecture?.output_modalities && !m.architecture.output_modalities.includes('text'))) return false;
  return ![IMAGE, TTS, STT, NO_TEXT].some((r) => r.test(id));
}
function priceOf(m: RawModel): [number, number] | undefined {
  // Inferway gives dollars for a million tokens, and a second price when there is a discount. OpenRouter gives dollars for one token.
  const p = m.effective_pricing ?? m.pricing ?? {};
  const pair = [p.input, p.output].every((x) => x !== undefined) ? [Number(p.input), Number(p.output)] : [Number(p.prompt) * 1e6, Number(p.completion) * 1e6];
  return pair.every((x) => Number.isFinite(x) && x >= 0) ? [pair[0], pair[1]] : undefined;
}
/** Models without a safety filter go last, and are never the usual choice. */
export const isUnfiltered = (id: string) => /uncensored|abliterated|unfiltered|nsfw/i.test(id);

export function modelsFor(kind: ModelKind, raw: RawModel[], gemini = false): ModelInfo[] {
  const all = raw.flatMap((m) => { const id = (gemini ? m.name?.replace(/^models\//, '') : m.id)?.trim(); return id ? [{ m, id }] : []; });
  const right = all.filter(({ m, id }) => fits(m, id, kind, gemini));
  // A service with names we do not know still shows everything it has.
  const list = right.length ? right : gemini ? [] : all;
  const seen = new Set<string>();
  return list
    .sort((a, b) => Number(isUnfiltered(a.id)) - Number(isUnfiltered(b.id)) || a.id.localeCompare(b.id, 'en', { numeric: true }))
    .filter(({ id }) => !seen.has(id) && seen.add(id))
    .slice(0, 600)
    .map(({ m, id }) => { const price = priceOf(m); return price ? { id, price } : { id }; });
}
