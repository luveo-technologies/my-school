import { cn } from 'cn';
import type { Role } from '@/types';

const LOOKS: Record<string, { bg: string; skin: string; hair: string; top: string }> = {
  bun: { bg: '#ffdf8f', skin: '#b97a56', hair: '#2b1d1a', top: '#2747e6' },
  short: { bg: '#d3ecf5', skin: '#8d5a3c', hair: '#1d1513', top: '#0e7490' },
  scarf: { bg: '#d6f0e4', skin: '#c68a63', hair: '#0f766e', top: '#115e59' },
  curly: { bg: '#ffd2c5', skin: '#9a6242', hair: '#241815', top: '#d97706' },
  plaits: { bg: '#fbdfe8', skin: '#b0724e', hair: '#2a1b18', top: '#be185d' },
  glasses: { bg: '#dbe5fb', skin: '#7d4f35', hair: '#171110', top: '#1d4ed8' },
  student: { bg: '#dfe5fb', skin: '#a9704d', hair: '#2b1d1a', top: '#4b5563' },
};

/** Small drawn faces, so the class has people in it without using photos. */
export function RoleAvatar({ look, talking, className }: { look: string; talking?: boolean; className?: string }) {
  const c = LOOKS[look] ?? LOOKS.student;
  return (
    <span className={cn('relative inline-flex size-9 shrink-0 overflow-hidden rounded-full ring-2 ring-transparent transition-shadow', talking && 'ring-brand', className)}>
      <svg viewBox="0 0 40 40" className="size-full" aria-hidden="true">
        <rect width="40" height="40" fill={c.bg} />
        {look === 'bun' && <circle cx="20" cy="6.5" r="4.2" fill={c.hair} />}
        {look === 'plaits' && <path d="M9 18c-3 5-3 11-1 15h4V17zM31 18c3 5 3 11 1 15h-4V17z" fill={c.hair} />}
        {look === 'scarf' && <path d="M20 5.500c-8 0-12 6-11.5 13.500C8.8 26 9 30 7 34h26c-2-4-1.8-8-1.5-15C32 11.5 28 5.5 20 5.500z" fill={c.hair} />}
        <path d="M6 41c1-7.5 6.5-11 14-11s13 3.5 14 11z" fill={c.top} />
        <path d="M16.5 25h7v5.500c0 2-7 2-7 0z" fill={c.skin} />
        <ellipse cx="20" cy="19.5" rx={look === 'scarf' ? 7.2 : 8} ry="9" fill={c.skin} />
        {(look === 'bun' || look === 'plaits' || look === 'student') && <path d="M11.5 19c-.5-8 3-11 8.5-11s9 3 8.5 11c-1.5-4.5-4-6.5-8-6.500S13 14.5 11.5 19z" fill={c.hair} />}
        {(look === 'short' || look === 'glasses') && <path d="M11.6 17c-.6-7.5 3-10 8.4-10s9 2.5 8.4 10c-1-3-2.4-4.7-4-5-3 .8-6 .8-8.8 0-1.6.3-3 2-4 5z" fill={c.hair} />}
        {look === 'curly' && <path d="M11 18c-2-3 0-5 .5-6C11 9 14 7 16 7.500c1.5-2.5 6-2.5 7.5 0 2.5-.5 5 2 4.5 4.5 1 1.5 2.5 3 1 6-1-2-1.5-4-3.5-5-4 1.5-7.5 1-11 0-2 1-2.5 3-3.5 5z" fill={c.hair} />}
        <circle cx="17" cy="19.5" r="1.1" fill="#1b1412" /><circle cx="23" cy="19.5" r="1.1" fill="#1b1412" />
        {look === 'glasses' && <g fill="none" stroke="#e5e7eb" strokeWidth="1.1"><circle cx="16.7" cy="19.5" r="3" /><circle cx="23.3" cy="19.5" r="3" /><path d="M19.7 19.300h.6" /></g>}
        {talking ? <ellipse cx="20" cy="24.3" rx="2.2" ry="1.6" fill="#5b1f1f" /> : <path d="M17.7 23.900c1.5 1.2 3.1 1.2 4.6 0" fill="none" stroke="#5b1f1f" strokeWidth="1.1" strokeLinecap="round" />}
      </svg>
    </span>
  );
}
export const lookOf = (roles: Role[], id: string) => roles.find((r) => r.id === id)?.avatar ?? 'student';
export const nameOf = (roles: Role[], id: string, you = 'You') => (id === 'student' ? you : (roles.find((r) => r.id === id)?.name ?? 'Teacher'));
