import { BookmarkIcon, FlameIcon, HammerIcon, MessagesSquareIcon, PresentationIcon, StethoscopeIcon } from 'lucide-react';

/** Every place in the app has its own cover colour. */
export const MODES = [
  { href: '/', label: 'Classroom', icon: PresentationIcon, tone: 'iris' },
  { href: '/daily', label: 'Daily quests', icon: FlameIcon, tone: 'sun' },
  { href: '/fix-my-maths', label: 'Fix My Work', icon: StethoscopeIcon, tone: 'coral' },
  { href: '/workspace', label: 'Study chat', icon: MessagesSquareIcon, tone: 'sky' },
  { href: '/pbl-v3', label: 'Projects', icon: HammerIcon, tone: 'mint' },
] as const;
/** The side menu has room for more than the bar on a phone. */
export const MORE = [
  { href: '/formula-pocket', label: 'Formula Pocket', icon: BookmarkIcon, tone: 'iris' },
] as const;
export const PLACES = [...MODES, ...MORE] as const;
