/** A student needs time to think and respond before the teacher explains. */
export const QUESTION_PAUSE_MS = 6_000;
export const MAX_QUESTION_PAUSE_MS = 12_000;

/** New and older question actions both get a useful pause, never the old 900 ms shortcut. */
export function questionPause(ms?: number): number {
  const value = typeof ms === 'number' && Number.isFinite(ms) ? ms : QUESTION_PAUSE_MS;
  return Math.round(Math.max(QUESTION_PAUSE_MS, Math.min(MAX_QUESTION_PAUSE_MS, value)));
}

/** Other short pauses retain their previous bounded behavior. */
export function playbackPause(ms: number, reason?: 'question' | 'thought'): number {
  if (reason === 'question') return questionPause(ms);
  const value = Number.isFinite(ms) ? ms : 0;
  return Math.max(0, Math.min(3_000, value));
}
