'use client';
import { useEffect, useState } from 'react';
import { LifeBuoyIcon } from 'lucide-react';
import { cn } from 'cn';
import type { TopicId } from '@/types';
import { Button } from '@/components/ui/button';
import { useT } from '@/lib/i18n';
import { log } from '@/lib/research';
import { Rich } from './math-text';

const NAMES = ['A nudge', 'The idea', 'The first step', 'Full solution'];
const PAUSE = 10;

/** Four hints, one at a time. The full solution only comes after a short pause to try again. */
export function HintLadder({ hints, topic, tool, onLevel, className }: { hints: readonly string[]; topic: TopicId; tool: string; onLevel?: (level: number) => void; className?: string }) {
  const t = useT();
  const [level, setLevel] = useState(0);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  const next = () => {
    const to = level + 1;
    setLevel(to);
    if (to === 3) setLeft(PAUSE);
    log({ tool, action: 'hint', topic, hintLevel: to });
    onLevel?.(to);
  };
  return (
    <div className={cn('space-y-3', className)}>
      {level > 0 && (
        <ol className="space-y-2" aria-live="polite">
          {hints.slice(0, level).map((hint, i) => (
            <li key={i} className="grid grid-cols-[auto_1fr] gap-x-3 rounded-lg border bg-card px-3.5 py-3 text-[15px] animate-in fade-in">
              <span className="mt-0.5 grid size-6 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand tabular-nums">{i + 1}</span>
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-medium">{t(NAMES[i])}</p>
                {hint.split('\n').map((line, k) => <p key={k} className="overflow-x-auto scroll-thin"><Rich text={line} /></p>)}
              </div>
            </li>
          ))}
        </ol>
      )}
      {level < 4 && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" onClick={next} disabled={left > 0}>
            <LifeBuoyIcon /> {level === 0 ? t("I'm stuck") : level === 3 ? t('Show the full solution') : t('Next hint')}
          </Button>
          {left > 0 && <span className="text-sm text-muted-foreground tabular-nums">{t('Try once more first. {n} s', { n: left })}</span>}
          {level > 0 && left === 0 && <span className="text-sm text-muted-foreground">{t('Hint {n} of 4', { n: level })}</span>}
        </div>
      )}
    </div>
  );
}
