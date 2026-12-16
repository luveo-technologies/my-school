'use client';
/** The levels of today, and the subjects they come from. */
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookPlusIcon, CheckIcon, FileTextIcon, ListIcon, PlusIcon, StarIcon, TrophyIcon } from 'lucide-react';
import { cn } from 'cn';
import type { DailyLevel, Subject } from '@/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useT } from '@/lib/i18n';
import { levelName } from '@/lib/papers/format';
import { dateKey, LEVELS_EACH, unitsOf } from '@/lib/quests/days';
import { STEPS } from '@/lib/quests/daily';
import { starters } from '@/lib/quests/source';
import { useDaily } from '@/stores/daily';
import { ChooseSubjects } from './choose-subjects';
import { PlayLevel } from './play-level';
import { SubjectIcon } from './subject-icon';
import { SubjectSheet } from './subject-sheet';

function LevelCard({ level, subject, now, onOpen }: { level: DailyLevel; subject?: Subject; now: boolean; onOpen: () => void }) {
  const t = useT();
  const kind = subject?.kind ?? 'weak';
  const done = !!level.doneAt;
  return (
    <li className={cn('relative rounded-3xl border-2 bg-card transition-colors has-[button:hover]:border-brand/60', now && 'border-brand', done && 'bg-muted/60')}>
      <button type="button" onClick={onOpen} className="group flex w-full items-center gap-4 rounded-3xl p-4 text-start outline-none focus-visible:ring-3 focus-visible:ring-ring sm:p-5">
        <SubjectIcon kind={kind} thick className="size-15 rounded-[20px]" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-muted-foreground">{subject ? t(subject.name) : t('For you')}</span>
          <span className="bidi line-clamp-2 text-lg leading-snug font-bold">{subject ? level.about : t('Your weak points')}</span>
          <span className="mt-1 block text-sm text-muted-foreground">{subject ? <>{t(STEPS[level.step].title)} · {t('{a} of {b}', { a: level.step + 1, b: LEVELS_EACH })}</> : t('Questions you got wrong before')}</span>
        </span>
        {done ? <span className="flex flex-col items-center gap-1.5"><span className="grid size-9 place-items-center rounded-full bg-good text-white"><CheckIcon className="size-5" strokeWidth={3.5} aria-label={t('Finished')} /></span><span className="flex" role="img" aria-label={t('{n} of 3 stars', { n: level.stars ?? 0 })}>{[1, 2, 3].map((n) => <StarIcon key={n} className={cn('size-3.5', n <= (level.stars ?? 0) ? 'fill-[#ffc83d] text-[#e5a50a]' : 'fill-muted text-border')} />)}</span></span>
          : <span className={cn('rounded-full px-4 py-2 text-sm font-bold', now ? 'bg-primary text-primary-foreground' : 'border-2')}>{t('Start')}</span>}
      </button>
    </li>
  );
}
export function Today() {
  const t = useT();
  const router = useRouter();
  const { subjects, books, days } = useDaily();
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const levels = days.find((d) => d.id === dateKey())?.levels ?? [];
  const left = levels.filter((l) => !l.doneAt);
  // Chapters whose three levels are all done, on any day.
  const done = useMemo(() => new Set(days.flatMap((d) => d.levels.filter((l) => l.doneAt && l.step === LEVELS_EACH - 1).map((l) => `${l.subjectId}/${l.about}`))), [days]);
  const next = () => setOpen(useDaily.getState().days.find((d) => d.id === dateKey())?.levels.find((l) => !l.doneAt)?.id ?? null);
  return (
    <div className="space-y-10">
      <section aria-labelledby="today" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="today" className="text-xl font-bold tracking-tight">{left.length ? t('Today’s levels') : t('All levels of today are done')}</h2><p className="text-sm text-muted-foreground tabular-nums">{t('{a} of {b} done', { a: levels.length - left.length, b: levels.length })}</p></div>
        {!left.length && levels.length > 0 && <div className="flex flex-wrap items-center gap-4 rounded-3xl bg-good-soft p-5"><span className="grid size-14 place-items-center rounded-2xl bg-[#ffc83d] text-[#4a3200] shadow-[0_5px_0_#d99a0b]"><TrophyIcon className="size-8" aria-hidden /></span><p className="min-w-48 flex-1 font-medium"><span className="block text-lg font-bold">{t('Well done!')}</span>{t('New levels come tomorrow. You can do one more in any subject below.')}</p></div>}
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">{levels.map((l) => <LevelCard key={l.id} level={l} subject={subjects.find((s) => s.id === l.subjectId) ?? (l.subjectId === 'weak' ? undefined : { id: '', kind: 'other', name: '', standard: 'term', grade: 9, topics: [], at: 0, step: 0, createdAt: 0, updatedAt: 0 })} now={l.id === left[0]?.id} onOpen={() => setOpen(l.id)} />)}</ul>
      </section>
      <section aria-labelledby="subjects" className="space-y-4">
        <div className="flex items-center justify-between gap-3"><h2 id="subjects" className="text-xl font-bold tracking-tight">{t('Your subjects')}</h2><Button variant="outline" onClick={() => setAdding(true)}><PlusIcon /> {t('Add a subject')}</Button></div>
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {subjects.map((s) => {
            const units = unitsOf(s, books, starters(s));
            const mine = books.filter((b) => b.subjectId === s.id);
            const finished = units.filter((u) => done.has(`${s.id}/${u.title}`)).length;
            const busy = left.some((l) => l.subjectId === s.id);
            return (
              <li key={s.id} className="flex flex-col gap-4 rounded-3xl border bg-card p-4 sm:p-5">
                <div className="flex items-center gap-3"><SubjectIcon kind={s.kind} /><div className="min-w-0 flex-1"><h3 className="truncate text-lg leading-tight font-bold">{t(s.name)}</h3><p className="truncate text-sm text-muted-foreground">{levelName(s, t)} · {mine.length ? <span className="bidi">{mine[0].name}</span> : s.topics.length ? t('{n} topics of yours', { n: s.topics.length }) : t('Starter topics')}</p></div></div>
                <div className="space-y-1.5"><div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full rounded-full bg-[#22b07d]" style={{ width: `${units.length ? (finished / units.length) * 100 : 0}%` }} /></div><p className="text-sm text-muted-foreground tabular-nums">{t(mine.length ? '{a} of {b} chapters finished' : '{a} of {b} topics finished', { a: finished, b: units.length })}</p></div>
                <div className="mt-auto flex flex-wrap gap-2">
                  <Button size="sm" variant={mine.length ? 'outline' : 'default'} onClick={() => setEdit(s.id)}>{mine.length ? <><ListIcon /> {t('Chapters')}</> : <><BookPlusIcon /> {t('Add your school book')}</>}</Button>
                  <Button size="sm" variant="outline" onClick={() => router.push(`/daily?tab=papers&subject=${s.id}`)}><FileTextIcon /> {t('Make a paper')}</Button>
                  {!busy && <Button size="sm" variant="ghost" onClick={() => void useDaily.getState().more(s.id).then(setOpen)}><PlusIcon /> {t('One more level')}</Button>}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      <Dialog open={adding} onOpenChange={setAdding}><DialogContent className="max-h-[90dvh] overflow-y-auto scroll-thin sm:max-w-2xl"><DialogHeader><DialogTitle>{t('Add a subject')}</DialogTitle></DialogHeader>{adding && <ChooseSubjects onDone={() => setAdding(false)} />}</DialogContent></Dialog>
      <SubjectSheet id={edit} finished={done} onClose={() => setEdit(null)} />
      {open && <PlayLevel key={open} id={open} onClose={() => setOpen(null)} onNext={next} />}
    </div>
  );
}
