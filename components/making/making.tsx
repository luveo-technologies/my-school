'use client';
/** Where a lesson is made after the student approves the plan. Everything on this page is the real state of the work. */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, PlayIcon, RefreshCwIcon, XIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from 'cn';
import type { Course, Scene } from '@/types';
import { PlanChat } from '@/components/generate/plan-chat';
import { KIND_LOOK, KindBadge } from '@/components/generate/outline-editor';
import { Thumb } from '@/components/classroom/page-list';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { isGame, kindOf, PAGE_KINDS } from '@/lib/content/kinds';
import { useMounted, useSeconds, useStill } from '@/lib/hooks';
import { useT } from '@/lib/i18n';
import { coverOf, toneVar } from '@/lib/tone';
import { useLibrary } from '@/stores/library';
import { useRun, writePages } from '@/stores/run';
import { displayScenes } from '@/lib/content/reveal';
import type { Stage, Thing, ThingKind } from './stage';

export function MakingRoute() {
  const t = useT();
  const mounted = useMounted();
  const id = decodeURIComponent(usePathname().split('/')[2] ?? '');
  const ready = useLibrary((s) => s.ready);
  const course = useLibrary((s) => s.courses.find((c) => c.id === id));
  if (!mounted || !ready) return <div className="grid h-dvh place-items-center"><Spinner className="size-6" /></div>;
  if (!course) return <Empty className="h-dvh"><EmptyHeader><EmptyTitle>{t('This lesson is not on this device')}</EmptyTitle></EmptyHeader><EmptyContent><Button asChild><Link href="/">{t('Go to my lessons')}</Link></Button></EmptyContent></Empty>;
  return <Making course={course} />;
}

/** What the app does with this kind of page. A quiz never shows its words here, because they hold the answers. */
const WORK: Record<ThingKind, string> = {
  slide: 'Choosing the layout, the pictures and what the teacher says',
  quiz: 'Writing the questions and checking every answer',
  simulation: 'Building the simulation and trying it out',
  game: 'Building the game and trying it out',
  code: 'Writing the task and running it',
  project: 'Building the levels one by one',
};
function Making({ course }: { course: Course }) {
  const t = useT();
  const { run, live, busy, warning, openFor } = useRun();
  const [picked, setPicked] = useState<string | null>(null);
  const outline = run?.courseId === course.id ? run.outline : undefined;
  const scenes = useMemo(() => displayScenes(course.scenes), [course.scenes]);
  const kind = (s: Scene): ThingKind => {
    const c = s.content;
    if (c) return (c.type === 'interactive' ? (isGame(c) ? 'game' : 'simulation') : c.type === 'pbl' ? 'project' : c.type) as ThingKind;
    return kindOf(s.plan ?? outline?.find((o) => o.id === s.id) ?? { type: 'slide' }) as ThingKind;
  };
  useEffect(() => { void openFor(course).then(() => writePages(course.id)); }, [course.id]);
  const things = useMemo(() => scenes.map((s): Thing => ({ id: s.id, kind: kind(s), state: live[s.id] ? 'writing' : s.status === 'pending' ? 'waiting' : s.status })), [scenes, live, outline]);
  const now = scenes.filter((s) => live[s.id]);
  const made = course.scenes.filter((s) => s.status === 'ready' && !live[s.id]).length;
  const failed = course.scenes.filter((s) => s.status === 'failed' && !live[s.id]);
  const working = busy.some((b) => b.startsWith(course.id)) || now.length > 0;
  const done = !working && course.scenes.every((s) => s.status !== 'pending');
  const look = scenes.find((s) => s.id === picked);
  const start = course.scenes[0]?.status === 'ready' || (done && made > 0);
  return (
    <div style={toneVar(coverOf(course))} className="dark relative flex min-h-dvh flex-col overflow-x-clip bg-[#090d2b] bg-[radial-gradient(70%_60%_at_50%_38%,#26349a_0%,#121a55_45%,transparent_78%)] text-foreground">
      <header className="relative z-10 flex items-center gap-2 px-3 pt-3 sm:px-6 sm:pt-5">
        <Button variant="ghost" size="icon" asChild className="rounded-full bg-white/8 hover:bg-white/15"><Link href="/" aria-label={t('Back to lessons')}><ArrowLeftIcon className="rtl:rotate-180" /></Link></Button>
        <div className="min-w-0 flex-1 px-1"><h1 className="bidi truncate text-base font-bold sm:text-xl">{course.title}</h1></div>
        <Button asChild={start} size="lg" disabled={!start} className="h-11 rounded-full bg-white px-5 font-semibold text-[#121845] hover:bg-white/90">{start ? <Link href={`/classroom/${course.id}`}><PlayIcon className="fill-current" /> <span className="max-sm:sr-only">{t('Open the lesson')}</span></Link> : <><PlayIcon /> <span className="max-sm:sr-only">{t('Open the lesson')}</span></>}</Button>
      </header>
      <Scene3D things={things} focus={picked} onPick={(id) => setPicked(id)} label={t('The pages of your lesson, going round an open book')} />
      <div className="relative z-10 mx-auto -mt-6 w-full max-w-5xl space-y-4 px-3 pb-6 sm:px-6">
        <div className="space-y-3 text-center" role="status">
          <p className="text-2xl font-extrabold tracking-tight sm:text-3xl">{done ? (failed.length ? t('Almost ready') : t('Your lesson is ready')) : t('{n} of {of} pages are ready', { n: made, of: course.scenes.length })}</p>
          <div className="mx-auto h-2 max-w-md overflow-hidden rounded-full bg-white/12" aria-hidden><div className="h-full rounded-full bg-gradient-to-r from-[#93a8ff] to-[#58dcb5] transition-[width] duration-700" style={{ width: `${(made / course.scenes.length) * 100}%` }} /></div>
          <p className="text-sm text-foreground/75">{done ? (start ? t('Open it, or ask for more pages below.') : t('Try the pages that are missing again.')) : start ? t('You can open it now. The other pages keep coming while you learn.') : t('Page 1 comes next. Then you can open the lesson.')}</p>
        </div>
        {warning && <p className="mx-auto max-w-2xl rounded-2xl bg-warn-soft px-4 py-2.5 text-center text-sm text-warn-text">{t(warning)}</p>}
        <div className={cn('grid gap-3', done ? 'lg:grid-cols-[1fr_24rem] lg:items-start' : 'sm:grid-cols-2')}>
          {!done && <AnimatePresence mode="popLayout" initial={false}>{now.slice(0, 2).map((s) => <Now key={s.id} scene={s} kind={kind(s)} page={course.scenes.indexOf(s) + 1} text={live[s.id].text} since={live[s.id].since} />)}</AnimatePresence>}
          {(look || done) && <div className={cn(!done && 'sm:col-span-2')}>{look ? <Look scene={look} kind={kind(look)} page={course.scenes.indexOf(look) + 1} course={course} onClose={() => setPicked(null)} /> : <Pages scenes={scenes} kind={kind} onPick={setPicked} />}</div>}
          {done && <PlanChat made className="bg-white/6" />}
        </div>
        {!done && <Pages scenes={scenes} kind={kind} onPick={setPicked} small />}
        {failed.length > 0 && !working && <div className="flex flex-wrap items-center justify-center gap-3 text-sm"><p>{failed.length === 1 ? t('1 page could not be made.') : t('{n} pages could not be made.', { n: failed.length })}</p><Button variant="outline" onClick={() => failed.forEach((s) => void writePages(course.id, s.id))}><RefreshCwIcon /> {t('Try again')}</Button></div>}
      </div>
    </div>
  );
}
/** One page while it is written: what is being done, and the newest words of the AI. */
function Now({ scene, kind, page, text, since }: { scene: Scene; kind: ThingKind; page: number; text: string; since: number }) {
  const t = useT();
  useSeconds(true);
  // The clock is read again every second.
  const seconds = Math.max(0, Math.round((Date.now() - since) / 1000));
  const words = kind === 'slide' || kind === 'project' ? text : '';
  return (
    <motion.article layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} className="flex min-h-36 flex-col gap-3 rounded-3xl border border-white/12 bg-white/8 p-4 backdrop-blur-xl">
      <div className="flex items-start gap-3">
        <KindBadge kind={kind} />
        <div className="min-w-0 flex-1"><p className="text-xs font-medium text-foreground/70">{t('Page {n}', { n: page })} · {t(PAGE_KINDS[kind].name)}</p><h2 className="bidi line-clamp-2 leading-snug font-bold">{scene.title}</h2></div>
        <span className="flex items-center gap-1.5 text-xs text-foreground/70 tabular-nums"><Spinner className="size-3.5" /> {t('{n} s', { n: seconds })}</span>
      </div>
      {words ? <p className="bidi line-clamp-3 border-s-2 border-(--tone) ps-3 text-sm leading-relaxed text-foreground/90" style={toneVar(KIND_LOOK[kind].tone)}>{words}<span className="ms-0.5 inline-block h-4 w-0.5 animate-pulse bg-current align-text-bottom" aria-hidden /></p> : <p className="text-sm text-foreground/80">{t(WORK[kind])}</p>}
    </motion.article>
  );
}
/** One page the student touched: the finished page itself, or what it is going to say. */
function Look({ scene, kind, page, course, onClose }: { scene: Scene; kind: ThingKind; page: number; course: Course; onClose: () => void }) {
  const t = useT();
  return (
    <article className="grid gap-4 rounded-3xl border border-white/12 bg-white/8 p-4 backdrop-blur-xl sm:grid-cols-[16rem_1fr]">
      <div className="overflow-hidden rounded-2xl border border-white/12 bg-white/5">{scene.content ? <Thumb scene={scene} cover={page === 1} /> : <div className="grid aspect-video place-items-center"><KindBadge kind={kind} className="size-14" /></div>}</div>
      <div className="min-w-0 space-y-2">
        <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><p className="text-xs font-medium text-foreground/70">{t('Page {n}', { n: page })} · {t(PAGE_KINDS[kind].name)}</p><h2 className="bidi text-lg leading-snug font-bold">{scene.title}</h2></div><Button variant="ghost" size="icon-sm" className="rounded-full" onClick={onClose} aria-label={t('Close')}><XIcon /></Button></div>
        {kind !== 'quiz' && <ul className="space-y-1 text-sm text-foreground/85">{scene.points.slice(0, 3).map((p) => <li key={p} className="bidi line-clamp-2">{p}</li>)}</ul>}
        {scene.status === 'ready' && <Button asChild size="sm" variant="outline" className="rounded-full"><Link href={`/classroom/${course.id}?page=${page}`}>{t('Open this page')} <ArrowRightIcon className="rtl:rotate-180" /></Link></Button>}
        {scene.status === 'failed' && <Button size="sm" variant="outline" className="rounded-full" onClick={() => void writePages(course.id, scene.id)}><RefreshCwIcon /> {t('Try again')}</Button>}
      </div>
    </article>
  );
}
function Pages({ scenes, kind, onPick, small }: { scenes: Scene[]; kind: (s: Scene) => ThingKind; onPick: (id: string) => void; small?: boolean }) {
  const t = useT();
  const live = useRun((s) => s.live);
  return (
    <ol className={cn('grid gap-2.5', small ? 'grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]' : 'grid-cols-2 sm:grid-cols-3')} aria-label={t('Pages')}>
      {scenes.map((s, i) => {
        const { Icon } = KIND_LOOK[kind(s)];
        const waiting = s.status === 'pending' && !live[s.id];
        return (
          <li key={s.id}>
            <button type="button" onClick={() => onPick(s.id)} className="group block w-full rounded-2xl text-start outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className={cn('relative block overflow-hidden rounded-2xl border border-white/12 transition-colors group-hover:border-white/40', live[s.id] && 'border-[#ffd54a]')}>
                {s.content && !live[s.id] ? <Thumb scene={s} cover={!i} /> : <span className={cn('grid aspect-video place-items-center bg-white/6', waiting && 'text-foreground/50')}><Icon className="size-6" /></span>}
                {s.content && !live[s.id] && <span className="absolute end-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-[#58dcb5] text-[#121845]"><CheckIcon className="size-3.5" /></span>}
              </span>
              <span className="mt-1.5 flex gap-1.5 px-1 text-xs leading-snug text-foreground/75"><span className="tabular-nums">{i + 1}</span><span className="bidi line-clamp-2">{s.title}</span></span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
/** The 3D part is loaded only here. Without WebGL or in Lite Mode the cards below say the same. */
function Scene3D({ things, focus, onPick, label }: { things: Thing[]; focus: string | null; onPick: (id: string) => void; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const still = useStill();
  const [off, setOff] = useState(false);
  const latest = useRef({ things, onPick, focus });
  useEffect(() => { latest.current = { things, onPick, focus }; stage.current?.set(things); }, [things, onPick, focus]);
  useEffect(() => { stage.current?.look(focus); }, [focus]);
  useEffect(() => {
    let gone = false;
    void import('./stage').then(({ makeStage }) => {
      if (gone || !canvas.current) return;
      stage.current = makeStage(canvas.current, { still, onPick: (id) => latest.current.onPick(id) });
      stage.current.set(latest.current.things);
    }).catch(() => setOff(true));
    return () => { gone = true; stage.current?.stop(); stage.current = null; };
  }, [still]);
  if (off) return <div className="h-8" />;
  return <canvas ref={canvas} role="img" aria-label={label} className="relative -mt-14 block h-[52dvh] min-h-72 w-full touch-pan-y" />;
}
