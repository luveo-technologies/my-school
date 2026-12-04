import type { CSSProperties } from 'react';
import type { Course, CoverTone, Scene } from '@/types';
import { isGame } from '@/lib/content/kinds';

/** The cover colours. Every place, lesson and kind of page has one, like the covers of school exercise books. */
export type Tone = CoverTone;
export const TONES: Tone[] = ['iris', 'coral', 'sun', 'mint', 'sky'];
export const toneVar = (tone: Tone) => ({ '--tone': `var(--${tone})` }) as CSSProperties;
/** For files that leave the app. The same values as the light theme in globals.css. */
export const TONE_HEX: Record<Tone, string> = { iris: '93A8FF', coral: 'FF9478', sun: 'FFC83D', mint: '58DCB5', sky: '76CDFF' };

/** A lesson from before covers were saved gets one from its title. */
export const coverOf = ({ title, cover }: Pick<Course, 'title' | 'cover'>): Tone => cover ?? TONES[[...title].reduce((n, c) => (n * 31 + c.codePointAt(0)!) >>> 0, 7) % TONES.length];
/** A new lesson takes the colour after the newest one, so two in a row never look the same. */
export function nextCover(courses: Course[]): Tone {
  const newest = courses.reduce<Course | null>((a, c) => (!a || c.createdAt > a.createdAt ? c : a), null);
  return newest ? TONES[(TONES.indexOf(coverOf(newest)) + 1) % TONES.length] : TONES[1];
}
/** Pages where the student does something. */
export const toneOf = (c: NonNullable<Scene['content']>): Tone => (c.type === 'quiz' ? 'sun' : c.type === 'code' ? 'sky' : c.type === 'pbl' ? 'mint' : c.type === 'interactive' && isGame(c) ? 'coral' : 'iris');
