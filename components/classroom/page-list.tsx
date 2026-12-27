'use client';
import { memo, useEffect, useRef } from 'react';
import { Code2Icon, GamepadIcon, HammerIcon, ListChecksIcon, SlidersHorizontalIcon } from 'lucide-react';
import { cn } from 'cn';
import type { Scene } from '@/types';
import { Skeleton } from '@/components/ui/skeleton';
import { isGame } from '@/lib/content/kinds';
import { useT } from '@/lib/i18n';
import { toneOf, toneVar } from '@/lib/tone';
import { SlideCanvas } from './slide-view';
import { displayScenes } from '@/lib/content/reveal';

/** Real small copy of a slide; other kinds show what they are. */
export const Thumb = memo(function Thumb({ scene, className, cover }: { scene?: Scene; className?: string; cover?: boolean }) {
  const t = useT();
  if (!scene?.content) return scene?.status === 'failed' ? <div className={cn('grid aspect-video place-items-center bg-warn-soft text-xs text-warn-text', className)}>{t('Not made')}</div> : <Skeleton className={cn('aspect-video rounded-none', className)} />;
  if (scene.content.type === 'slide') return <div inert className={cn('overflow-hidden', className)}><SlideCanvas content={scene.content} cover={cover} /></div>;
  const c = scene.content;
  const [Icon, label] = c.type === 'quiz' ? ([ListChecksIcon, t('{n} questions', { n: c.questions.length })] as const)
    : c.type === 'code' ? ([Code2Icon, t('Code')] as const)
    : c.type === 'pbl' ? ([HammerIcon, t('Project')] as const)
    : isGame(c) ? ([GamepadIcon, t('Game')] as const) : ([SlidersHorizontalIcon, t('Try it')] as const);
  return <div style={toneVar(toneOf(c))} className={cn('on-cover cover-lines flex aspect-video flex-col items-center justify-center gap-1.5 text-xs font-semibold', className)}><Icon className="size-6" />{label}</div>;
});
export function PageList({ scenes, index, onPick, className }: { scenes: Scene[]; index: number; onPick: (i: number) => void; className?: string }) {
  const t = useT();
  const now = useRef<HTMLButtonElement>(null);
  useEffect(() => { now.current?.scrollIntoView({ block: 'nearest' }); }, [index]);
  const shown = displayScenes(scenes);
  return (
    <ol className={cn('space-y-3 overflow-y-auto scroll-thin p-3', className)} aria-label={t('Pages')}>
      {shown.map((s, i) => (
        <li key={s.id}>
          <button ref={i === index ? now : undefined} type="button" onClick={() => onPick(i)} aria-current={i === index ? 'page' : undefined} className="group block w-full rounded-lg text-start outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="block overflow-hidden rounded-lg border transition-colors group-hover:border-brand/50 group-aria-[current=page]:border-brand group-aria-[current=page]:ring-2 group-aria-[current=page]:ring-brand"><Thumb scene={s} cover={!i} /></span>
            <span className="mt-1.5 flex gap-1.5 px-0.5 text-xs leading-snug text-muted-foreground group-aria-[current=page]:text-foreground"><span className="tabular-nums">{i + 1}</span><span className="bidi line-clamp-2">{s.title}</span></span>
          </button>
        </li>
      ))}
    </ol>
  );
}
