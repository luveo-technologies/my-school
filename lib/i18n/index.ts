'use client';
import { useCallback, useMemo } from 'react';
import { create } from 'zustand';
import type { Locale, TopicId } from '@/types';
import { TOPIC_NAMES } from '@/lib/config';
import { useSettings } from '@/stores/settings';

export const LANGUAGES: { id: Locale; short: string; name: string; note: string }[] = [
  { id: 'mixed', short: 'Mixed', name: 'English + සිංහල', note: 'English lessons with Sinhala help' },
  { id: 'en', short: 'EN', name: 'English', note: 'Everything in English' },
  { id: 'si', short: 'සිං', name: 'සිංහල', note: 'මෙනු සහ පැහැදිලි කිරීම් සිංහලෙන්' },
  { id: 'ta', short: 'த', name: 'தமிழ்', note: 'பட்டியல்கள் தமிழில்' },
  { id: 'ar', short: 'ع', name: 'العربية', note: 'القوائم بالعربية' },
];

export type Vars = Record<string, string | number>;
type Words = Record<string, string>;
/** Each language is its own file, so an English reader never downloads the others. */
const FILES: Partial<Record<Locale, () => Promise<{ default: Words }>>> = {
  si: () => import('./si.json'),
  ta: () => import('./ta.json'),
  ar: () => import('./ar.json'),
};
const useWords = create<Partial<Record<Locale, Words>>>(() => ({}));
/** Fetches the words for a language once. Offline without them, the text stays English. */
export async function loadWords(locale: Locale) {
  const file = FILES[locale];
  if (!file || useWords.getState()[locale]) return;
  try { useWords.setState({ [locale]: (await file()).default }); } catch { /* English still reads well */ }
}

/** English text is the key, so a missing translation still reads well. */
function put(words: Words | undefined, text: string, vars?: Vars) {
  const out = words?.[text] ?? text;
  return vars ? out.replace(/\{(\w+)\}/g, (m, k: string) => String(vars[k] ?? m)) : out;
}
export function useT() {
  const locale = useSettings((s) => s.locale);
  const words = useWords((s) => s[locale]);
  return useCallback((text: string, vars?: Vars) => put(words, text, vars), [words]);
}
/** The same outside React, for messages that are written once and kept. */
export const say = (text: string, vars?: Vars) => put(useWords.getState()[useSettings.getState().locale], text, vars);
export function useTopicName() {
  const t = useT();
  return useCallback((id: TopicId) => t(TOPIC_NAMES[id]?.en ?? id), [t]);
}
/** Picks the Sinhala version of lesson text when the student works in Sinhala. */
export function useSpoken() {
  const locale = useSettings((s) => s.locale);
  return useMemo(() => (en: string, si?: string) => (locale === 'si' && si ? si : en), [locale]);
}
