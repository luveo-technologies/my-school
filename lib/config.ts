import type { Role, TopicId } from '@/types';

export const APP_NAME = 'My School';

/** The model used only by the site's own Inferway key. Personal Inferway keys keep their own choices. */
export const SITE_INFERWAY_TEXT_MODEL = 'qwen/qwen4-35b-a3b-uncensored';

/** The one place that names AI models. Checked against provider lists in December 2026. */
export const DEFAULT_MODEL = 'gemini-flash-lite-latest';
export const MODELS = {
  gemini: { text: DEFAULT_MODEL, image: 'gemini-3.1-flash-image', tts: 'gemini-3.8-flash-lite-tts', stt: DEFAULT_MODEL },
  /** OpenAI retires its /audio/speech models in January 2027, so there is no usual voice model. Settings lists the ones the key has. */
  openai: { text: 'gpt-6-luna', image: 'gpt-image-2.6-flare', tts: '', stt: 'gpt-transcribe' },
  /** Used here for text only. Settings lists every model the key can use. */
  inferway: { text: 'openai/gpt-6-luna', image: '', tts: '', stt: '' },
} as const;
export type Provider = keyof typeof MODELS;
/** Where each provider answers. All of these speak the OpenAI format; Gemini has its own library. */
export const ADDRESS: Record<Exclude<Provider, 'gemini'>, string> = { openai: 'https://api.openai.com/v1', inferway: 'https://api.inferway.ai/v1' };

export const MAX_UPLOAD_MB = 15;
/** School books are read in the browser, so only the memory of the device sets the limit. */
export const MAX_BOOK_MB = 80;

export const DEFAULT_ROLES: Role[] = [
  { id: 'teacher', kind: 'teacher', name: 'Ms. Nadeesha', trait: 'Explains slowly and always says why.', avatar: 'bun', pitch: 1.05 },
  { id: 'assistant', kind: 'assistant', name: 'Ruwan', trait: 'Repeats hard parts in simple words and in Sinhala.', avatar: 'short', pitch: 0.95 },
  { id: 'curious', kind: 'classmate', name: 'Fathima', trait: 'Asks the question you were afraid to ask.', avatar: 'scarf', pitch: 1.25 },
  { id: 'joker', kind: 'classmate', name: 'Sahan', trait: 'Jokes a lot, and makes the common mistakes.', avatar: 'curly', pitch: 1.1 },
  { id: 'notes', kind: 'classmate', name: 'Kavya', trait: 'Writes the short version everyone copies.', avatar: 'plaits', pitch: 1.3 },
  { id: 'thinker', kind: 'classmate', name: 'Arjun', trait: 'Tests every rule with real numbers.', avatar: 'glasses', pitch: 0.9 },
];

export const TOPIC_NAMES: Record<TopicId, { en: string; si: string }> = {
  'algebraic-fractions': { en: 'Algebraic fractions', si: 'වීජීය භාග' },
  'linear-equations': { en: 'Linear equations', si: 'සරල සමීකරණ' },
  'simultaneous-equations': { en: 'Simultaneous equations', si: 'සමගාමී සමීකරණ' },
  inequalities: { en: 'Inequalities', si: 'අසමානතා' },
  formulae: { en: 'Formulae', si: 'සූත්‍ර' },
  graphs: { en: 'Graphs', si: 'ප්‍රස්තාර' },
  statistics: { en: 'Statistics', si: 'සංඛ්‍යානය' },
  'word-problems': { en: 'Word problems', si: 'වාක්‍ය ගැටලු' },
  other: { en: 'Other', si: 'වෙනත්' },
};
export const ERROR_NAMES = {
  concept: 'Idea not clear',
  formula: 'Formula',
  calculation: 'Calculation',
  careless: 'Careless slip',
  misread: 'Misread the question',
  method: 'Method',
  other: 'Other',
} as const;
