'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useReducedMotion } from 'motion/react';
import { useSettings } from '@/stores/settings';

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const m = matchMedia(query);
      m.addEventListener('change', notify);
      return () => m.removeEventListener('change', notify);
    },
    () => matchMedia(query).matches,
    () => false,
  );
}
export const usePhone = () => useMedia('(max-width: 767px)');
export function useDark(): boolean {
  const theme = useSettings((s) => s.theme);
  const system = useMedia('(prefers-color-scheme: dark)');
  return theme === 'dark' || (theme === 'system' && system);
}
/** True when the page should not move: Lite Mode or the device setting. */
export function useStill(): boolean {
  const lite = useSettings((s) => s.lite);
  return !!useReducedMotion() || lite;
}
/** False on the server and first render, so saved settings never cause a mismatch. */
export function useMounted(): boolean {
  return useSyncExternalStore(() => () => {}, () => true, () => false);
}
export function useSeconds(running: boolean): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setN((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  return n;
}
