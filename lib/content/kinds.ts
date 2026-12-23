import type { InteractiveContent, OutlineItem } from '@/types';

export const isGame = (c: InteractiveContent) => (c.style ? c.style === 'game' : ['match-game', 'word-match', 'word-catch', 'race', 'order-steps'].includes(c.kind));
/** The kinds of page a student can choose in the plan. */
export const PAGE_KINDS: Record<string, { name: string; item: Pick<OutlineItem, 'type' | 'want'> }> = {
  slide: { name: 'Slide', item: { type: 'slide' } },
  quiz: { name: 'Quiz', item: { type: 'quiz' } },
  simulation: { name: 'Simulation', item: { type: 'interactive', want: 'simulation' } },
  game: { name: 'Game', item: { type: 'interactive', want: 'game' } },
  code: { name: 'Code', item: { type: 'code' } },
  project: { name: 'Project', item: { type: 'pbl' } },
};
export const kindOf = (i: Pick<OutlineItem, 'type' | 'want'>) => (i.type === 'interactive' ? i.want ?? 'simulation' : i.type === 'pbl' ? 'project' : i.type);
