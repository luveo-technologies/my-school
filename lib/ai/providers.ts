import 'server-only';
import { ApiError, GoogleGenAI, type Content, type Part } from '@google/genai';
import { z } from 'zod';
import { KEY_REFUSED } from '@/lib/ai/model-list';
import { ADDRESS, MODELS, type Provider } from '@/lib/config';
import { publicUrl } from './guard';
import { readJson } from './json';

/** Sent by the browser when the user added their own key in Settings. Never stored or logged here. */
export const overrideSchema = z
  .object({ provider: z.enum(['gemini', 'openai', 'inferway']), key: z.string().min(1).max(400), baseUrl: z.string().max(300).default(''), model: z.string().max(200).default('') })
  .optional();
export type Override = z.infer<typeof overrideSchema>;
export interface ModelConfig {
  provider: Provider;
  key: string;
  baseUrl: string;
  model: string;
}
export type Image = { mime: string; data: string };

export const geminiKey = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
/** Only "OpenAI or compatible" has an address of its own choice. */
const addressOf = (provider: Provider, typed = '') => (provider === 'gemini' ? '' : provider === 'openai' && typed ? typed : ADDRESS[provider]);

/** The keys of this site. Gemini and OpenAI can also do voices and pictures. */
function siteModel(kind: 'text' | 'image' | 'tts' | 'stt'): ModelConfig | null {
  const own = (provider: Provider, key: string, address = '') => ({ provider, key, baseUrl: addressOf(provider, address), model: process.env[kind === 'text' ? 'MY_SCHOOL_MODEL' : `MY_SCHOOL_${kind.toUpperCase()}_MODEL`] || MODELS[provider][kind] });
  if (kind === 'text' && process.env.INFERWAY_API_KEY) return own('inferway', process.env.INFERWAY_API_KEY);
  if (geminiKey()) return own('gemini', geminiKey());
  if (process.env.OPENAI_API_KEY) return own('openai', process.env.OPENAI_API_KEY, process.env.OPENAI_BASE_URL);
  return null;
}
export function textModel(override: Override, jobModel?: string): ModelConfig | null {
  const base = override ? { ...override, baseUrl: addressOf(override.provider, override.baseUrl), model: override.model || MODELS[override.provider].text } : siteModel('text');
  return base && { ...base, model: jobModel || base.model };
}

/** Voice, picture and speech-to-text have their own model. Inferway is not used for them. */
export function mediaModel(override: Override, kind: 'image' | 'tts' | 'stt'): ModelConfig | null {
  if (!override) return siteModel(kind);
  if (override.provider === 'inferway') return null;
  return { ...override, baseUrl: addressOf(override.provider, override.baseUrl), model: override.model || MODELS[override.provider][kind] };
}

export class ModelError extends Error {}
/** Says in plain words why a provider did not answer. */
export async function refusal(r: Response): Promise<ModelError> {
  const text = await r.text().catch(() => '');
  // A web page instead of JSON comes from a firewall in front of the service, so the key can still be right.
  if (r.status === 403 && /^\s*</.test(text)) return new ModelError('The AI service blocked this server, not your key. Run My School on another computer or host and try again.');
  return new ModelError(why(r.status, text));
}
function why(status: number, text: string): string {
  if (status === 401 || (status === 400 && /api.?key/i.test(text))) return KEY_REFUSED;
  if (/content_policy|content_filter/i.test(text)) return 'The AI service refused this text. Say it in another way.';
  if (/context_length/i.test(text)) return 'This is too long for the model. Use less text, or choose another model.';
  if ((status === 400 || status === 422) && /image|vision|modalit/i.test(text)) return 'This model cannot read pictures. Choose another one in Settings.';
  if (status === 402) return 'This key has no credit left. Add credit at the AI service, or choose a free model.';
  if (status === 403) return 'The AI service does not let this key do that. Look at the settings of the key there.';
  if (status === 404) return 'The AI service does not have this model. Choose another one in Settings.';
  if (status === 429) return 'This key has reached its limit for now. Wait a little, or choose another model.';
  if (status >= 500) return 'The AI service has a problem right now. Try again soon, or choose another model.';
  return `The AI service answered with error ${status}.`;
}
/** Errors from the Gemini library and from the network, in the same plain words. */
export function plainError(error: unknown): unknown {
  if (error instanceof ApiError) return new ModelError(why(error.status, error.message));
  if (error instanceof Error && (error.name === 'TimeoutError' || /fetch failed|terminated/.test(error.message))) return new ModelError('The AI service did not answer. Check the address and the internet.');
  return error;
}

/** A long answer can take minutes, so only silence counts. Models that think first are silent for a while. */
const SILENCE = 90_000;
const LONGEST = 280_000;
function patience(outer?: AbortSignal) {
  const late = new AbortController();
  const stop = () => late.abort(new ModelError('The AI service took too long. Try again, or choose a faster model.'));
  let quiet = setTimeout(stop, SILENCE);
  const end = setTimeout(stop, LONGEST);
  return {
    signal: outer ? AbortSignal.any([outer, late.signal]) : late.signal,
    heard: () => { clearTimeout(quiet); quiet = setTimeout(stop, SILENCE); },
    done: () => { clearTimeout(quiet); clearTimeout(end); },
    /** Some libraries throw their own error when they are stopped. */
    reason: (error: unknown) => (late.signal.aborted ? late.signal.reason : error),
  };
}

interface Ask {
  system: string;
  prompt: string;
  images?: Image[];
  json?: boolean;
  signal?: AbortSignal;
}

/** Streams plain text from whichever provider is set. */
export async function* streamText(config: ModelConfig, ask: Ask): AsyncGenerator<string> {
  const time = patience(ask.signal);
  try {
    for await (const piece of config.provider === 'gemini' ? fromGemini(config, ask, time.signal) : fromOpenAi(config, ask, time.signal)) {
      time.heard();
      if (piece) yield piece;
    }
  } catch (error) {
    throw time.reason(plainError(error));
  } finally {
    time.done();
  }
}
async function* fromGemini(config: ModelConfig, ask: Ask, signal: AbortSignal): AsyncGenerator<string> {
  const ai = new GoogleGenAI({ apiKey: config.key });
  const parts: Part[] = [...(ask.images ?? []).map((i) => ({ inlineData: { mimeType: i.mime, data: i.data } })), { text: ask.prompt }];
  const contents: Content[] = [{ role: 'user', parts }];
  const stream = await ai.models.generateContentStream({
    model: config.model,
    contents,
    config: { systemInstruction: ask.system, abortSignal: signal, ...(ask.json ? { responseMimeType: 'application/json' } : {}) },
  });
  for await (const chunk of stream) yield chunk.text ?? '';
}
/** OpenAI, Inferway and every service with the same format. An empty piece only means that the service is still there. */
async function* fromOpenAi(config: ModelConfig, ask: Ask, signal: AbortSignal): AsyncGenerator<string> {
  const url = await publicUrl(`${config.baseUrl.replace(/\/+$/, '')}/chat/completions`);
  const content = ask.images?.length
    ? [{ type: 'text', text: ask.prompt }, ...ask.images.map((i) => ({ type: 'image_url', image_url: { url: `data:${i.mime};base64,${i.data}` } }))]
    : ask.prompt;
  const extras = {
    ...(ask.json ? { response_format: { type: 'json_object' } } : {}),
    // Inferway holds the price of the longest possible answer before it starts, so without a limit a small balance is refused.
    ...(config.provider === 'inferway' ? { max_tokens: 32_000 } : {}),
  };
  const send = (more: object) => fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${config.key}` },
    body: JSON.stringify({
      model: config.model,
      stream: true,
      messages: [{ role: 'system', content: ask.system }, { role: 'user', content }],
      ...more,
    }),
  });
  let response = await send(extras);
  // Some models do not know the JSON switch or allow only shorter answers. The prompt asks for JSON too, so it also works without.
  if (Object.keys(extras).length && (response.status === 400 || response.status === 422)) {
    const first = response;
    response = await send({});
    if (!response.ok) throw await refusal(first);
  }
  if (!response.ok || !response.body) throw await refusal(response);
  let buffer = '';
  for await (const piece of response.body.pipeThrough(new TextDecoderStream()) as unknown as AsyncIterable<string>) {
    yield '';
    buffer += piece;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const data = line.replace(/^data:\s*/, '').trim();
      if (!data || data === '[DONE]' || !line.startsWith('data:')) continue;
      const part = JSON.parse(data) as { choices?: { delta?: { content?: string } }[]; error?: unknown };
      if (part.error) throw new ModelError('The AI service stopped in the middle of its answer. Try again.');
      const delta = part.choices?.[0]?.delta?.content;
      if (delta) yield delta;
    }
  }
}

export async function askText(config: ModelConfig, ask: Ask, onText?: (all: string) => void): Promise<string> {
  let out = '';
  for await (const piece of streamText(config, ask)) { out += piece; onText?.(out); }
  return out;
}

/** Asks for JSON, repairs small faults in it, checks its shape, and gives the model one chance to correct it. */
export async function askJson<S extends z.ZodType>(config: ModelConfig, schema: S, ask: Ask, onText?: (all: string) => void): Promise<z.output<S>> {
  let note = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const parsed = readJson(await askText(config, { ...ask, json: true, prompt: ask.prompt + note }, onText));
    if (parsed === undefined) {
      note = '\n\nYour last answer was not valid JSON. Reply with one JSON object only.';
      continue;
    }
    const checked = schema.safeParse(parsed);
    if (checked.success) return checked.data;
    note = `\n\nYour last JSON had these problems: ${checked.error.issues.slice(0, 6).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}. Send the full corrected JSON.`;
  }
  throw new ModelError('The AI answer did not have the right shape.');
}
