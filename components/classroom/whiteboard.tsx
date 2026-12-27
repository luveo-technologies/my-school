'use client';
import { PlayIcon, Trash2Icon, XIcon } from 'lucide-react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Rich, Tex } from '@/components/maths/math-text';
import { arrowPath, markPath } from '@/lib/content/board';
import { useT } from '@/lib/i18n';
import type { ShownShape } from '@/stores/player';
import type { Tone } from '@/types';
import { INK, TEXT, u } from './slide-view';

const TONES: Tone[] = ['ink', 'muted', 'primary', 'amber', 'emerald', 'red', 'sky', 'violet', 'coral'];

/** Draws each new shape as if by hand. Shapes from earlier steps are already there. */
export function Whiteboard({ shapes, freshFrom, onClose, onRemove, onContinue }: { shapes: ShownShape[]; freshFrom: number; onClose: () => void; onRemove: () => void; onContinue: () => void }) {
  const t = useT();
  const fresh = Math.max(1, shapes.length - freshFrom);
  // The pen goes from shape to shape while the teacher talks: slower for a few shapes, faster for many.
  const each = Math.min(0.32, 3.2 / fresh);
  const at = (i: number) => (i - freshFrom) * each;
  const pen = (i: number, long = 0.55) => (i < freshFrom ? undefined : { strokeDasharray: 1, strokeDashoffset: 1, animation: `ink ${long}s ease-out ${at(i)}s forwards` });
  const show = (i: number, extra = 0) => (i < freshFrom ? undefined : { opacity: 0, animation: `appear .35s ease-out ${at(i) + extra}s forwards` });
  /** Words come from left to right, like handwriting. */
  const write = (i: number, letters: number) => (i < freshFrom ? undefined : { clipPath: 'inset(-20% 100% -20% 0)', animation: `write ${Math.min(1.3, 0.25 + letters * 0.022)}s linear ${at(i)}s forwards` });
  return (
    <div className="@container board absolute inset-0 z-20 overflow-hidden animate-in fade-in" dir="ltr" role="img" aria-label={t('Whiteboard')}>
      <svg viewBox="0 0 1000 562.5" className="absolute inset-0 size-full" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <defs>{TONES.map((tone) => <marker key={tone} id={`board-${tone}`} viewBox="0 0 12 12" refX="8.5" refY="6" markerWidth="5" markerHeight="5" orient="auto"><path d="M2 1.5L9 6L2 10.5" fill="none" stroke={INK[tone]} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></marker>)}</defs>
        {shapes.map(({ key, shape: s }, i) => {
          const common = { stroke: INK[s.tone], pathLength: 1, style: pen(i) };
          const wash = 'filled' in s && s.filled ? `color-mix(in oklab, ${INK[s.tone]} 14%, transparent)` : undefined;
          if (s.kind === 'rect') return <g key={key}>{wash && <rect x={s.x} y={s.y} width={s.w} height={s.h} rx="16" fill={wash} style={show(i, 0.2)} />}<rect x={s.x} y={s.y} width={s.w} height={s.h} rx="16" {...common} /></g>;
          if (s.kind === 'circle') return <g key={key}>{wash && <circle cx={s.x} cy={s.y} r={s.r} fill={wash} style={show(i, 0.2)} />}<circle cx={s.x} cy={s.y} r={s.r} {...common} /></g>;
          if (s.kind === 'path') return <path key={key} d={s.d} {...common} />;
          if (s.kind === 'mark') return <path key={key} d={markPath(s)} {...common} strokeWidth="5" />;
          if (s.kind === 'arrow') return s.dash || i < freshFrom
            ? <path key={key} d={arrowPath(s)} stroke={INK[s.tone]} strokeDasharray={s.dash ? '3 12' : undefined} markerEnd={`url(#board-${s.tone})`} style={show(i)} />
            // The tip comes when the line has arrived.
            : <g key={key}><path d={arrowPath(s)} {...common} /><path d={arrowPath(s)} stroke="transparent" markerEnd={`url(#board-${s.tone})`} style={show(i, 0.4)} /></g>;
          return null;
        })}
      </svg>
      {shapes.map(({ key, shape: s }, i) =>
        s.kind === 'text' ? (
          <div key={key} className={cn('absolute', TEXT[s.tone], s.w ? 'text-balance' : 'whitespace-nowrap', s.align === 'center' && 'text-center')} style={{ left: u(s.x), top: u(s.y), width: s.w ? u(s.w) : undefined, fontFamily: 'var(--font-hand)', fontSize: `max(${u(s.size)}, 11px)`, lineHeight: 1.2, ...write(i, s.text.length) }}><Rich text={s.text} plain /></div>
        ) : s.kind === 'formula' ? (
          <div key={key} className={cn('absolute whitespace-nowrap', TEXT[s.tone])} style={{ left: u(s.x), top: u(s.y), fontSize: `max(${u(s.size)}, 11px)`, lineHeight: 1.3, ...write(i, 20) }}><Tex tex={s.tex} /></div>
        ) : null,
      )}
      {!shapes.length && <p className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">{t('Nothing is drawn on this page.')}</p>}
      <div className="absolute end-2 top-2 flex gap-1">
        <Button variant="outline" size="sm" className="rounded-full bg-card" onClick={onContinue} aria-label={t('Continue lesson')}><PlayIcon /> <span className="max-sm:sr-only">{t('Continue')}</span></Button>
        <Button variant="outline" size="icon-sm" className="rounded-full bg-card text-destructive" onClick={onRemove} aria-label={t('Remove whiteboard')}><Trash2Icon /></Button>
        <Button variant="outline" size="icon-sm" className="rounded-full bg-card" onClick={onClose} aria-label={t('Close whiteboard')}><XIcon /></Button>
      </div>
    </div>
  );
}
