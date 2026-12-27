import type { Scene } from '@/types';

/** While pages are being written, reveal only the pages up to the current one. */
export function displayScenes(scenes: Scene[]): Scene[] {
  const current = scenes.findIndex((s) => s.status === 'pending');
  if (current < 0) return scenes;
  // Adding a page to an existing lesson can put a pending page before ready
  // pages. Keep those saved pages reachable; only a pending suffix is revealed
  // gradually during the initial sequential generation.
  const laterFinished = scenes.slice(current + 1).some((s) => s.status !== 'pending');
  return laterFinished ? scenes : scenes.slice(0, current + 1);
}
