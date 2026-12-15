'use client';
import { useSyncExternalStore } from 'react';
import type { Role } from '@/types';
import { toSpeech } from '@/lib/math/plain';
import { aiFor } from '@/lib/api';
import { useSettings } from '@/stores/settings';
import { polish, wav } from './voice/files';
import { engineNow, hasKokoro, sound, soundAhead, useKokoro } from './voice/kokoro';
import { cut, foreign, kokoroOf } from './voice/voices';

const listeners = new Set<() => void>();
let voices: SpeechSynthesisVoice[] = [];
const refresh = () => {
  const now = window.speechSynthesis.getVoices();
  // Some browsers give a new empty list on every call; telling React about it would never end.
  if (now.length === voices.length && now.every((v, i) => v.voiceURI === voices[i].voiceURI)) return;
  voices = now;
  listeners.forEach((f) => f());
};
const watch = (notify: () => void) => {
  if (typeof speechSynthesis === 'undefined') return () => {};
  listeners.add(notify);
  speechSynthesis.addEventListener('voiceschanged', refresh);
  refresh();
  return () => {
    listeners.delete(notify);
    if (!listeners.size) speechSynthesis.removeEventListener('voiceschanged', refresh);
  };
};
export const useVoices = (): SpeechSynthesisVoice[] => useSyncExternalStore(watch, () => voices, () => NONE);
const NONE: SpeechSynthesisVoice[] = [];
const voiceFor = (lang: string) => voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
export const isSinhala = (text: string) => /[\u0D80-\u0DFF]/.test(text);
const langOf = (text: string) => (isSinhala(text) ? 'si' : /[\u0B80-\u0BFF]/.test(text) ? 'ta' : /[\u0600-\u06FF]/.test(text) ? 'ar' : 'en');

/** One player for every made voice. Phones let a page play sound later only through a player that was started by a tap. */
let player: HTMLAudioElement | null = null;
let url = '';
let finishNow: (() => void) | null = null;
export function stopSpeaking() {
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  player?.pause();
  if (useKokoro.getState().waiting) useKokoro.setState({ waiting: false });
  finishNow?.();
  finishNow = null;
}
function play(sound: Blob, rate: number, volume: number): Promise<void> {
  URL.revokeObjectURL(url);
  url = URL.createObjectURL(sound);
  const audio = (player ??= new Audio());
  return new Promise((ok, bad) => {
    audio.onended = () => ok();
    audio.onerror = () => bad(new Error('sound'));
    audio.src = url;
    audio.playbackRate = rate;
    audio.volume = volume;
    audio.play().catch(bad);
  });
}
/** The teacher speaks a little slower than the others: students listen in their second language. The voice itself speaks at the chosen speed, which sounds better than playing it faster. */
const paceOf = (role: Role | undefined, rate: number) => Math.round(rate * (role?.id === 'teacher' ? 0.95 : 1) * 100) / 100;
const partsOf = (text: string, role: Role | undefined) => cut(toSpeech(text)).map((part) => ({ text: part, voice: kokoroOf(role), speed: paceOf(role, useSettings.getState().rate) }));

/** Makes the next lines while this one plays, so the class does not wait. */
export function getReady(lines: { text: string; role?: Role }[]): void {
  const { voiceOn, volume } = useSettings.getState();
  if (engineNow() !== 'kokoro' || !voiceOn || volume === 0) return;
  void hasKokoro().then((yes) => { if (yes) soundAhead(lines.filter((l) => !foreign(l.text)).flatMap((l) => partsOf(l.text, l.role))); });
}

/** Says one line. Ends when the voice ends, or after a reading time when there is no voice. */
export function speak(text: string, role: Role | undefined): Promise<void> {
  stopSpeaking();
  const { voiceOn, rate, volume } = useSettings.getState();
  const voiceEngine = engineNow();
  const reading = Math.max(1500, (text.split(/\s+/).length * 370) / rate);
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      clearTimeout(timer);
      if (finishNow === done) finishNow = null;
      resolve();
    };
    finishNow = done;
    const wait = (ms = reading) => { clearTimeout(timer); timer = setTimeout(done, ms); };
    if (!voiceOn || volume === 0) return wait();
    /** The voice of the device. A language is only read when the device really has a voice for it. */
    const local = () => {
      const lang = langOf(text);
      const pool = typeof speechSynthesis === 'undefined' ? [] : voiceFor(lang);
      if (!pool.length) return wait();
      const u = new SpeechSynthesisUtterance(toSpeech(text));
      u.voice = pool.find((v) => v.voiceURI === role?.voiceURI) ?? pool.find((v) => /en-(IN|GB)|si/.test(v.lang)) ?? pool[0];
      u.lang = u.voice.lang;
      u.rate = rate;
      u.volume = volume;
      u.pitch = role?.pitch ?? 1;
      u.onend = done;
      u.onerror = () => wait();
      // Some browsers never report the end of speech, so there is always a limit.
      wait(reading * 3 + 4000);
      speechSynthesis.speak(u);
    };
    if (voiceEngine === 'browser' || (voiceEngine === 'kokoro' && foreign(text))) return local();
    if (!player) { player = new Audio(SILENCE); void player.play().catch(() => {}); }
    const mine = () => finishNow === done;
    const cloud = async () => {
      const r = await fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: toSpeech(text), role: role?.id ?? 'teacher', ...(await aiFor('tts')) }) });
      if (!r.ok) throw new Error('tts');
      const sound = await r.blob();
      if (mine()) await play(sound, rate, volume);
    };
    const kokoro = async () => {
      if (!(await hasKokoro())) throw new Error('none');
      for (const part of partsOf(text, role)) {
        if (!mine()) return;
        const slow = setTimeout(() => { if (mine()) useKokoro.setState({ waiting: true }); }, 400);
        const pcm = await Promise.race([sound(part.text, part.voice, part.speed), new Promise<never>((_, late) => setTimeout(() => late(new Error('late')), 90_000))]).finally(() => clearTimeout(slow));
        if (!mine()) return;
        useKokoro.setState({ waiting: false });
        await play(wav([polish(pcm, part.text)]), 1, volume);
      }
    };
    void (voiceEngine === 'cloud' ? cloud() : kokoro()).then(done, () => {
      if (!mine()) return;
      useKokoro.setState({ waiting: false });
      local();
    });
  });
}
/** A tenth of a second of nothing. */
const SILENCE = `data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACA${'gICA'.repeat(133)}`;
