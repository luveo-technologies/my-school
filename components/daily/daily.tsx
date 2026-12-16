'use client';
/** Daily quests and papers: levels for every day in the student's own subjects, and model papers made for this student. */
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { CheckIcon, FileTextIcon, FlameIcon, ZapIcon } from 'lucide-react';
import { cn } from 'cn';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useT } from '@/lib/i18n';
import { toneVar } from '@/lib/tone';
import { dateKey, streakOf, weekOf, xpOf } from '@/lib/quests/days';
import { useDaily } from '@/stores/daily';
import { useLearning } from '@/stores/learning';
import { usePapers } from '@/stores/papers';
import { useSettings } from '@/stores/settings';
import { Papers } from './papers';
import { ChooseSubjects } from './choose-subjects';
import { Today } from './today';

function Week() {
  const t = useT();
  const days = useDaily((s) => s.days);
  const today = dateKey();
  const lang = useSettings((s) => s.locale);
  const names = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(lang === 'mixed' ? 'en' : lang, { weekday: 'narrow' }));
  const streak = streakOf(days);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4 pt-3">
      <p className="flex items-center gap-2"><FlameIcon className={cn('size-9', streak ? 'fill-[#ff6a3d] text-[#b8370f]' : 'text-tile-ink/45')} strokeWidth={2} aria-hidden /><span className="text-3xl leading-none font-extrabold tabular-nums">{streak}</span><span className="text-sm leading-tight font-semibold">{streak === 1 ? t('day in a row') : t('days in a row')}</span></p>
      <ol className="flex gap-1.5" aria-label={t('This week')}>
        {weekOf(days).map((d, i) => {
          const all = d.of > 0 && d.done >= d.of;
          return <li key={d.id} className="flex flex-col items-center gap-1 text-xs font-bold"><span className="leading-normal rtl:pb-1" aria-hidden>{names[i]}</span><span className={cn('grid size-8 place-items-center rounded-full border-2 border-tile-ink/25 text-xs font-bold tabular-nums', d.done > 0 && 'border-tile-ink bg-tile-ink text-white', d.id === today && !d.done && 'border-tile-ink')}>{all ? <CheckIcon className="size-4" strokeWidth={3.5} aria-hidden /> : d.done || ''}</span><span className="sr-only">{new Date(`${d.id}T12:00`).toLocaleDateString(lang === 'mixed' ? 'en' : lang, { weekday: 'long' })}: {t('{n} levels', { n: d.done })}</span></li>;
        })}
      </ol>
      <p className="flex items-center gap-1.5 text-lg font-extrabold tabular-nums"><ZapIcon className="size-5 fill-tile-ink" aria-hidden /> {xpOf(days)} XP</p>
    </div>
  );
}
export function Daily() {
  const t = useT();
  const router = useRouter();
  const tab = useSearchParams().get('tab') === 'papers' ? 'papers' : 'today';
  const { ready, subjects, books } = useDaily();
  const learned = useLearning((s) => s.ready);
  const making = usePapers((s) => Object.keys(s.making).length);
  useEffect(() => { void useDaily.getState().load(); void usePapers.getState().load(); }, []);
  // A tab that stays open over midnight gets the levels of the new day when the student comes back to it.
  useEffect(() => {
    if (!ready || !learned) return;
    const plan = () => { if (document.visibilityState === 'visible') void useDaily.getState().plan(); };
    plan();
    document.addEventListener('visibilitychange', plan);
    return () => document.removeEventListener('visibilitychange', plan);
  }, [ready, learned, subjects, books]);
  const go = (v: string) => router.replace(v === 'papers' ? '/daily?tab=papers' : '/daily', { scroll: false });
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-3 pb-10 sm:px-6">
      <header style={toneVar('sun')} className="cover-glow space-y-1.5 rounded-3xl bg-(--tone) p-5 text-tile-ink sm:p-7">
        <h1 className="text-2xl font-bold tracking-tight sm:text-[32px] sm:leading-tight">{t('Daily quests and papers')}</h1>
        {subjects.length ? <Week /> : <p className="max-w-2xl text-tile-ink/85">{t('Short levels for every day, and exam papers made for you.')}</p>}
      </header>
      <Tabs value={tab} onValueChange={go} className="gap-6">
        <TabsList className="h-12 w-full max-w-md rounded-2xl p-1"><TabsTrigger value="today" className="h-10 rounded-xl text-base font-semibold"><FlameIcon /> {t('Today')}</TabsTrigger><TabsTrigger value="papers" className="h-10 rounded-xl text-base font-semibold"><FileTextIcon /> {t('Papers')}{making > 0 && <span className="size-2 rounded-full bg-brand motion-safe:animate-pulse" aria-label={t('Being made')} />}</TabsTrigger></TabsList>
        <TabsContent value="today">{!ready ? <Loading /> : subjects.length ? <Today /> : <ChooseSubjects first />}</TabsContent>
        <TabsContent value="papers">{ready ? <Papers /> : <Loading />}</TabsContent>
      </Tabs>
    </div>
  );
}
const Loading = () => <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-28 rounded-3xl" /><Skeleton className="h-28 rounded-3xl" /></div>;
