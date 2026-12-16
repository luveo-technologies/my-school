'use client';
/** Writes a daily level, then plays it over the whole screen. */
import { useEffect, useMemo, useState } from 'react';
import { XIcon } from 'lucide-react';
import { Dialog as Raw } from 'radix-ui';
import type { Project, QuestLevel, QuestProgress } from '@/types';
import { LevelPlayer, Big } from '@/components/project/level';
import { Button } from '@/components/ui/button';
import { useHasAi } from '@/lib/api';
import { NO_PROGRESS } from '@/lib/content/projects';
import { useT } from '@/lib/i18n';
import { useDaily } from '@/stores/daily';
import { SubjectIcon } from './subject-icon';

export function PlayLevel({ id, onClose, onNext }: { id: string; onClose: () => void; onNext: () => void }) {
  const t = useT();
  const hasAi = useHasAi();
  const row = useDaily((s) => s.days.flatMap((d) => d.levels).find((l) => l.id === id));
  const subject = useDaily((s) => s.subjects.find((x) => x.id === row?.subjectId));
  const [level, setLevel] = useState<QuestLevel | null>(null);
  const [fault, setFault] = useState('');
  const [turn, setTurn] = useState(0);
  const [progress, setProgress] = useState<QuestProgress>(NO_PROGRESS);
  useEffect(() => {
    const stop = new AbortController();
    useDaily.getState().open(id, stop.signal).then((l) => { if (!stop.signal.aborted) setLevel(l); }, (e: unknown) => { if (!stop.signal.aborted) setFault(e instanceof Error ? e.message : 'That did not work. Try again.'); });
    return () => stop.abort();
  }, [id, turn]);
  const title = subject ? row?.about ?? '' : t('Your weak points');
  const work = useMemo((): Pick<Project, 'id' | 'title' | 'brief' | 'quest'> => ({ id, title: subject?.name ?? 'Weak points', brief: title, quest: progress }), [id, subject, title, progress]);
  return (
    <Raw.Root open onOpenChange={(v) => !v && onClose()}>
      <Raw.Portal>
        <Raw.Content aria-describedby={undefined} onEscapeKeyDown={(e) => { if (level) e.preventDefault(); }} className="fixed inset-0 z-50 overflow-y-auto bg-background outline-none">
          <Raw.Title className="sr-only">{title}</Raw.Title>
          {level ? (
            <LevelPlayer project={work} level={{ ...level, title }} back="Back to today" onSave={(change) => setProgress((p) => ({ ...p, ...change(p) }))} onAnswer={(task, ok) => useDaily.getState().answered(id, task, ok)} onClose={onClose}
              onDone={(stars, xp, next) => { void useDaily.getState().finish(id, stars, xp).then(() => (next ? onNext() : onClose())); }} />
          ) : (
            <div className="grid min-h-dvh place-items-center px-5">
              <Button variant="ghost" size="icon" className="absolute start-4 top-4 rounded-full" onClick={onClose} aria-label={t('Leave this level')}><XIcon /></Button>
              <div className="flex max-w-md flex-col items-center gap-5 text-center" role="status">
                <SubjectIcon kind={subject?.kind ?? 'weak'} thick className={fault ? 'size-24 rounded-[30px]' : 'size-24 rounded-[30px] motion-safe:animate-[float-y_1.6s_ease-in-out_infinite]'} />
                <div className="space-y-1.5"><p className="bidi text-2xl font-extrabold tracking-tight">{title}</p><p className="text-lg text-muted-foreground">{fault ? t(fault) : hasAi ? t('The AI is writing your level.') : t('Making your level.')}</p></div>
                {fault && <div className="flex gap-3"><Big good onClick={() => { setFault(''); setTurn((n) => n + 1); }}>{t('Try again')}</Big><Button variant="ghost" size="lg" className="h-12" onClick={onClose}>{t('Close')}</Button></div>}
              </div>
            </div>
          )}
        </Raw.Content>
      </Raw.Portal>
    </Raw.Root>
  );
}
