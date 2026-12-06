/** Kept apart from the store so the server layout can read it. */
import type { Locale } from '@/types';

export const DIRECTION: Record<Locale, { lang: string; dir: 'ltr' | 'rtl' }> = {
  mixed: { lang: 'en', dir: 'ltr' },
  en: { lang: 'en', dir: 'ltr' },
  si: { lang: 'si', dir: 'ltr' },
  ta: { lang: 'ta', dir: 'ltr' },
  ar: { lang: 'ar', dir: 'rtl' },
};
/** Runs before the first paint so the page never flashes the wrong theme or direction. */
export const BOOT_SCRIPT = `try{var s=(JSON.parse(localStorage.getItem('my-school')||'{}').state)||{},h=document.documentElement,d=s.theme==='dark'||((!s.theme||s.theme==='system')&&matchMedia('(prefers-color-scheme: dark)').matches);h.classList.toggle('dark',d);h.classList.toggle('lite',!!s.lite);var L=${JSON.stringify(DIRECTION)}[s.locale];if(L){h.lang=L.lang;h.dir=L.dir}}catch(e){}`;
