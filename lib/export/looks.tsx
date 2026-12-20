'use client';
/** The look of a slide outside the app: real colours for PowerPoint, the ground styles for a web page, and icons as pictures. */
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Glyph } from '@/components/classroom/icon';
import type { Ground, Tone } from '@/types';

const LIGHT: Record<Tone, string> = { ink: '141A3C', muted: '535B7E', primary: '2747E6', amber: 'B45309', emerald: '047857', red: 'C02626', sky: '0B5F94', violet: '6431C9', coral: 'B23A14' };
const NIGHT: Record<Tone, string> = { ink: 'F6F8FF', muted: 'CDD3EE', primary: 'B9C8FF', amber: 'FFD874', emerald: '86F0C4', red: 'FF9F94', sky: '9EDCFF', violet: 'D6C6FF', coral: 'FFBDAB' };
/** `card` is what a card without a colour of its own stands on. */
export interface Look { back: string; card: string; line: string; ink: Record<Tone, string>; dark: boolean }
const BACK: Record<Ground, string> = { paper: 'FFFFFF', violet: 'E3E9FF', grid: 'FFFFFF', dots: 'FFFFFF', cover: 'FFFFFF', night: '0F1640', ocean: '073C5C', forest: '0D3B2D', plum: '3A1454', dusk: '3A1F58', sand: 'FCF2DD', sky: 'E2F2FF', mint: 'E0F8EE', rose: 'FFECEE' };
export function lookOf(ground: Ground, cover: string): Look {
  const dark = ['night', 'ocean', 'forest', 'plum', 'dusk'].includes(ground);
  const back = ground === 'cover' ? cover : BACK[ground];
  return { back, dark, ink: dark ? NIGHT : ground === 'cover' ? { ...LIGHT, primary: '141A3C', muted: '2A3163', sky: '141A3C', violet: '141A3C', coral: '141A3C' } : LIGHT, card: dark ? mix('FFFFFF', back, 0.12) : 'FFFFFF', line: dark ? mix('FFFFFF', back, 0.3) : mix('141A3C', back, 0.18) };
}
/** `a` over `b`. PowerPoint gets the colour that is really seen. */
export function mix(a: string, b: string, part: number): string {
  const at = (s: string, i: number) => parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return [0, 1, 2].map((i) => Math.round(at(a, i) * part + at(b, i) * (1 - part)).toString(16).padStart(2, '0')).join('').toUpperCase();
}
export function glyphSvg(name: string, colour: string): string {
  const box = document.createElement('div');
  const root = createRoot(box);
  flushSync(() => root.render(<Glyph name={name} />));
  const svg = box.querySelector('svg');
  svg?.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg?.setAttribute('stroke', colour);
  svg?.removeAttribute('class');
  const out = svg?.outerHTML ?? '';
  root.unmount();
  return out;
}
/** The styles of the grounds and cards, read from the app itself, so that both always look the same. */
export function groundCss(): string {
  const out: string[] = [];
  for (const sheet of document.styleSheets) {
    let rules: CSSRuleList;
    try { rules = sheet.cssRules; } catch { continue; }
    const read = (list: CSSRuleList) => { for (const r of list) { if (r instanceof CSSStyleRule && /^\.(ground|slab)\b/.test(r.selectorText)) out.push(r.cssText); else if (r instanceof CSSLayerBlockRule || r instanceof CSSSupportsRule) read(r.cssRules); } };
    read(rules);
  }
  return out.join('\n');
}
