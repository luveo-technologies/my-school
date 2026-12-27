'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ArrowRightIcon, CheckIcon, ClockIcon, RotateCcwIcon } from 'lucide-react';
import { cn } from 'cn';
import { RoleAvatar } from '@/components/app/avatar';
import { Websites } from '@/components/app/websites';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { kindOf, PAGE_KINDS } from '@/lib/content/kinds';
import { useMounted } from '@/lib/hooks';
import { useT } from '@/lib/i18n';
import { useRun } from '@/stores/run';
import { OutlineEditor } from './outline-editor';
import { PlanChat } from './plan-chat';

/** The plan of a lesson. Nothing is made before the student approves it here. */
export function Preview() {
  const t = useT();
  const id = useSearchParams().get('run') ?? '';
  const mounted = useMounted();
  const router = useRouter();
  const { run, title, topic, engine, warning, planning, talking, plan, patch, setOutline, begin, open } = useRun();
  const [missing, setMissing] = useState(false);
  const [starting, setStarting] = useState(false);
  const asked = useRef('');
  const step = run?.id === id ? run.step : null;

  useEffect(() => {
    if (!mounted) return;
    void open(id).then((found) => setMissing(!found));
  }, [id, mounted, open]);
  useEffect(() => {
    if (!step || asked.current === `${id}-${step}`) return;
    asked.current = `${id}-${step}`;
    // A new or older run enters the outline directly. It never starts a web
    // search merely because a saved run says that a search was in progress.
    if (step === 'roles' || step === 'search') void patch({ step: 'outline' });
    if (!planning && step === 'outline' && !run?.outline.length) void plan();
  }, [step, id, plan, patch, run?.outline.length, planning]);
  // An approved plan belongs to a lesson, so its page is the one where the lesson is made.
  useEffect(() => { if (run?.id === id && run.courseId) router.replace(`/making/${run.courseId}`); }, [run?.id, run?.courseId, id, router]);

  if (missing) return <Empty className="min-h-[60vh]"><EmptyHeader><EmptyTitle>{t('This lesson plan is not on this device')}</EmptyTitle></EmptyHeader><EmptyContent><Button asChild><Link href="/">{t('Make a new lesson')}</Link></Button></EmptyContent></Empty>;
  if (!step || !run || run.courseId) return <div className="grid min-h-[60vh] place-items-center"><Spinner className="size-6" /></div>;

  const ready = step === 'outline' && !planning && run.outline.length > 0;
  const steps: [string, string][] = [['plan', t('Plan the pages')], ['approve', t('You approve')], ['make', t('Make the lesson')]];
  const at = steps.findIndex(([k]) => k === (step === 'search' ? 'search' : ready ? 'approve' : 'plan'));
  const minutes = Math.round(run.outline.reduce((n, i) => n + (i.type === 'slide' ? 1.5 : i.type === 'quiz' ? 3 : i.type === 'pbl' ? 0 : 2), 0));
  const count = Object.entries(run.outline.reduce<Record<string, number>>((n, i) => { const k = kindOf(i); return { ...n, [k]: (n[k] ?? 0) + 1 }; }, {}));
  const approve = () => { if (starting) return; setStarting(true); void begin().then((course) => router.push(`/making/${course}`)); };
  const button = <Button size="lg" className="h-12 rounded-full px-6 text-base font-semibold max-lg:flex-1 lg:w-full" onClick={approve} disabled={!ready || talking || starting}>{starting ? <Spinner /> : <CheckIcon />} {t('Approve and make it')} <ArrowRightIcon className="ms-auto rtl:rotate-180 max-lg:hidden" /></Button>;
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 max-lg:pb-36 sm:px-6 sm:py-8">
      <header className="space-y-4">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-2" aria-label={t('Steps')}>
          {steps.map(([k, label], i) => (
            <li key={k} aria-current={i === at ? 'step' : undefined} className="flex items-center gap-2">
              {i > 0 && <span className={cn('h-px w-5 sm:w-8', i <= at ? 'bg-brand' : 'bg-border')} aria-hidden />}
              <span className={cn('flex h-8 items-center gap-2 rounded-full px-3 text-sm font-medium', i === at ? 'bg-brand-soft text-brand' : i < at ? 'text-good-text' : 'text-muted-foreground')}>{i < at ? <CheckIcon className="size-4" /> : i === at && !ready && step !== 'failed' ? <Spinner className="size-3.5" /> : <span className="text-xs tabular-nums">{i + 1}</span>}{label}</span>
            </li>
          ))}
        </ol>
        <div className="space-y-1.5">
          <h1 className="bidi max-w-3xl text-3xl font-extrabold tracking-tight sm:text-4xl">{title || run.prompt.slice(0, 80)}</h1>
          <p className="text-muted-foreground">{ready ? t('This is only the plan. Read it, change it, and approve it when it is right.') : step === 'search' ? t('Reading what websites say about it.') : step === 'outline' && !planning && !run.outline.length ? t('No pages could be made from the available notes.') : t('The pages of your lesson are being planned.')}</p>
        </div>
      </header>
      {warning && <Alert><AlertTitle>{t('Good to know')}</AlertTitle><AlertDescription>{t(warning)}</AlertDescription></Alert>}
      {step === 'failed' && <Alert variant="destructive"><AlertTitle>{t('The plan stopped')}</AlertTitle><AlertDescription className="space-y-3"><p>{t(run.error ?? '')}</p><Button size="sm" variant="outline" onClick={() => void plan()}><RotateCcwIcon /> {t('Try again')}</Button></AlertDescription></Alert>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section className="min-w-0 space-y-3" aria-label={t('Plan')}>
          {run.outline.length > 0 && <OutlineEditor items={run.outline} onChange={setOutline} />}
          {(planning || step === 'search') && <div className="space-y-2" role="status"><span className="sr-only">{t('Adding pages')}</span>{Array.from({ length: run.outline.length ? 1 : 4 }, (_, i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div>}
          {step === 'outline' && !planning && !run.outline.length && <Empty className="rounded-3xl border bg-card"><EmptyHeader><EmptyTitle>{t('No pages yet')}</EmptyTitle></EmptyHeader><EmptyContent className="space-y-4"><p className="text-sm text-muted-foreground">{t(warning || 'Add notes, ask the AI to use web search, or try the plan again.')}</p><Button variant="outline" onClick={() => void plan()}><RotateCcwIcon /> {t('Try again')}</Button></EmptyContent></Empty>}
        </section>
        <aside className="space-y-4 lg:sticky lg:top-18">
          <section className="space-y-4 rounded-3xl border bg-card p-5 max-lg:hidden">
            <div className="flex items-baseline justify-between gap-3"><p className="text-3xl font-extrabold tabular-nums">{run.outline.length}<span className="ms-1.5 text-base font-semibold text-muted-foreground">{t('pages')}</span></p>{ready && <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><ClockIcon className="size-4" /> {t('about {n} min', { n: Math.max(3, minutes) })}</p>}</div>
            <ul className="flex flex-wrap gap-1.5">{count.map(([k, n]) => <li key={k} className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">{n} × {t(PAGE_KINDS[k].name)}</li>)}</ul>
            {button}
            <p className="text-sm text-muted-foreground">{t('No page is made before you approve.')} {engine === 'model' ? t('Planned by the AI model you chose.') : topic === 'other' ? t('Planned on this device from your notes or explicitly supplied websites.') : t('Planned from the lessons written into this app.')}</p>
          </section>
          {step === 'outline' && !planning && <PlanChat />}
          <section className="space-y-3 rounded-3xl border bg-card p-4">
            <h2 className="font-bold">{t('Your class')}</h2>
            <ul className="grid grid-cols-2 gap-x-3 gap-y-3">{run.roles.map((r) => <li key={r.id} className="flex min-w-0 items-center gap-2.5"><RoleAvatar look={r.avatar} className="size-9" /><span className="min-w-0"><span className="block truncate text-sm font-medium">{r.name}</span><span className="block truncate text-xs text-muted-foreground">{r.id === 'teacher' ? t('Teaches') : t('Asks questions')}</span></span></li>)}</ul>
          </section>
          <div className="px-1"><Websites list={run.sources} /></div>
        </aside>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t bg-background/95 p-3 backdrop-blur-md max-md:bottom-16 lg:hidden">{button}</div>
    </div>
  );
}
