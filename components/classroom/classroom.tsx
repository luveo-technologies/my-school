'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftIcon, BookmarkIcon, PanelRightIcon, PencilIcon, PlusIcon, RefreshCwIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from 'cn';
import type { Course } from '@/types';
import { ThemeButton, LanguageMenu, CalculatorButton } from '@/components/app/top-controls';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useHasAi } from '@/lib/api';
import { useMedia, useMounted, useStill } from '@/lib/hooks';
import { useT } from '@/lib/i18n';
import { coverOf, toneVar } from '@/lib/tone';
import { log } from '@/lib/research';
import { useLibrary } from '@/stores/library';
import { usePlayer } from '@/stores/player';
import { useRun, writePages } from '@/stores/run';
import { useSettings } from '@/stores/settings';
import { useUi } from '@/stores/ui';
import { Completion } from './completion';
import { Dock } from './dock';
import { ExportMenu } from './export-menu';
import type { MakeMode } from './make-dialog';
import { PageList } from './page-list';
import { PlayerBar } from './player-bar';
import { ClassChat, Notes } from './side-panel';
import { renewCourse } from '@/lib/content/deck';
import { displayScenes } from '@/lib/content/reveal';
import { SlideCanvas, SlideFlow } from './slide-view';

const Editor = dynamic(() => import('./editor/editor').then((m) => m.Editor));
const Whiteboard = dynamic(() => import('./whiteboard').then((m) => m.Whiteboard));
const QuizView = dynamic(() => import('./quiz-view').then((m) => m.QuizView));
const InteractiveView = dynamic(() => import('./interactive-view').then((m) => m.InteractiveView));
const CodePage = dynamic(() => import('./code-page').then((m) => m.CodePage));
const MakeDialog = dynamic(() => import('./make-dialog').then((m) => m.MakeDialog));
const PblPage = dynamic(() => import('./pbl-page').then((m) => m.PblPage));

export function ClassroomRoute() {
  const t = useT();
  const mounted = useMounted();
  // Read from the address, so the copy kept for offline use works for every lesson.
  const id = decodeURIComponent(usePathname().split('/')[2] ?? '');
  const ready = useLibrary((s) => s.ready);
  const saved = useLibrary((s) => s.courses.find((c) => c.id === id));
  const course = useMemo(() => saved && renewCourse(saved), [saved]);
  if (!mounted || !ready) return <div className="grid h-dvh place-items-center"><Spinner className="size-6" /></div>;
  if (!course)
    return (
      <Empty className="h-dvh"><EmptyHeader><EmptyTitle>{t('This lesson is not on this device')}</EmptyTitle><EmptyDescription>{t('Open it in the browser where you made it, or open the lesson file here.')}</EmptyDescription></EmptyHeader><EmptyContent><Button asChild><Link href="/">{t('Go to my lessons')}</Link></Button></EmptyContent></Empty>
    );
  return <Classroom course={course} />;
}

export function Classroom({ course }: { course: Course }) {
  const t = useT();
  const { index, status, finished, spotlight, how, laser, shapes, boardOpen, freshFrom, push, video, courseId, open, leave, goTo, toggleBoard, removeBoard, play, ask, finish } = usePlayer();
  const busy = useRun((s) => s.busy.some((b) => b.startsWith(course.id)));
  const wide = useMedia('(min-width: 1024px)');
  const phone = useMedia('(max-width: 767px)');
  const still = useStill();
  const [editing, setEditing] = useState(false);
  const [side, setSide] = useState(true);
  const [tab, setTab] = useState('class');
  const [hand, setHand] = useState(false);
  const [pointer, setPointer] = useState(false);
  const [mark, setMark] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [make, setMake] = useState<MakeMode>(null);
  const hasAi = useHasAi();
  const root = useRef<HTMLDivElement>(null);
  const scenes = useMemo(() => displayScenes(course.scenes), [course.scenes]);
  const scene = courseId === course.id ? scenes[index] : scenes[0];
  const kind = scene?.content?.type;
  const total = scenes.length;

  useEffect(() => {
    // The page where a lesson is made can send a student straight to one page.
    const page = Number(new URLSearchParams(location.search).get('page'));
    open(course, page > 0 ? page - 1 : 0);
    if (location.search) history.replaceState(null, '', location.pathname);
    log({ tool: 'classroom', action: 'open', topic: course.topic });
    void writePages(course.id);
    return leave;
    // Only when another lesson is opened: saving pages must not restart the class.
  }, [course.id]);
  const [seen, setSeen] = useState(index);
  if (seen !== index) { setSeen(index); setMark(null); }
  useEffect(() => {
    const media = video && document.getElementById(`media-${video.elementId}`);
    if (media instanceof HTMLMediaElement) void media.play().catch(() => {});
  }, [video]);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggleFull = () => void (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen())?.catch(() => {});

  useEffect(() => {
    if (editing) return;
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable || document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) return;
      const s = useSettings.getState();
      const p = usePlayer.getState();
      const rtl = document.documentElement.dir === 'rtl';
      const go = (by: number) => { if (by > 0 && p.index === total - 1) { if (!p.finished) p.finish(); } else p.goTo(p.index + by); };
      const run: Record<string, () => void> = {
        ' ': () => { if (el.tagName !== 'BUTTON' && el.tagName !== 'SUMMARY') p.toggle(); },
        ArrowLeft: () => go(rtl ? 1 : -1), ArrowRight: () => go(rtl ? -1 : 1),
        ArrowUp: () => s.set({ volume: Math.min(1, +(s.volume + 0.1).toFixed(1)) }), ArrowDown: () => s.set({ volume: Math.max(0, +(s.volume - 0.1).toFixed(1)) }),
        m: () => s.set({ voiceOn: !s.voiceOn }), c: () => setSide((v) => !v), t: () => setHand(true), v: () => setHand(true), w: p.toggleBoard, F11: toggleFull,
      };
      const action = run[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!action || (e.key === ' ' && (el.tagName === 'BUTTON' || el.tagName === 'SUMMARY')) || (kind !== 'slide' && e.key === 'w')) return;
      e.preventDefault();
      action();
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [editing, kind, total]);

  const onAsk = (text: string) => { setTab(wide ? 'chat' : tab); if (wide) setSide(true); void ask(text); };
  const next = index < total - 1 ? () => goTo(index + 1) : finish;
  const stage = useMemo(() => {
    if (!scene) return null;
    const change = hasAi ? () => { usePlayer.getState().pause(); setMake('change'); } : undefined;
    if (scene.status === 'failed') return <div className="m-auto space-y-3 p-8 text-center"><p>{t('This page could not be made.')}</p><Button onClick={() => void writePages(course.id, scene.id)} disabled={busy}>{busy ? <Spinner /> : <RefreshCwIcon />} {t('Try again')}</Button></div>;
    if (!scene.content) return <div className="m-auto flex items-center gap-3 p-8 text-muted-foreground"><Spinner /> {scene.plan && hasAi ? t('The AI is making this page and testing it.') : t('This page is being written.')}</div>;
    if (scene.content.type === 'quiz') return <div className="size-full overflow-y-auto scroll-thin bg-paper"><QuizView key={scene.id} content={scene.content} courseId={course.id} title={course.title} sceneId={scene.id} onAsk={onAsk} onNext={next} /></div>;
    if (scene.content.type === 'interactive') return <InteractiveView key={`${scene.id}-${scene.content.html?.length ?? 0}`} content={scene.content} topic={scene.topic} lesson={course} push={push} onChange={change} className="size-full" />;
    if (scene.content.type === 'code') return <CodePage key={`${scene.id}-${scene.content.goal}-${scene.content.solution.length}`} scene={scene} content={scene.content} courseId={course.id} onChange={change} />;
    if (scene.content.type === 'pbl') return <div className="flex size-full overflow-y-auto scroll-thin bg-paper"><PblPage content={scene.content} title={scene.title} course={course} page={scene.id} onChange={change} /></div>;
    return null;
    // onAsk and next only close over values listed here.
  }, [scene, course, push, busy, t, index, wide, hasAi]);

  if (editing) return <Editor course={course} index={index} onDone={(i) => { setEditing(false); open(useLibrary.getState().courses.find((c) => c.id === course.id) ?? course, i); }} />;

  const slide = scene?.content?.type === 'slide' ? scene.content : null;
  const light = mark ?? spotlight;
  const bar = <PlayerBar total={total} steps={scene?.actions.length ?? 0} pointer={pointer} onPointer={() => { setPointer(!pointer); setMark(null); }} full={full} onFull={toggleFull} canPlay={!!scene?.actions.length} slide={!!slide} />;
  const board = boardOpen && slide && <Whiteboard shapes={shapes} freshFrom={freshFrom} onClose={toggleBoard} onRemove={removeBoard} onContinue={() => { toggleBoard(); play(); }} />;
  const dock = <Dock roles={course.roles} open={hand} setOpen={setHand} onAsk={onAsk} />;
  const room = (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="@container-[size] relative grid min-h-0 flex-1 place-items-center p-4 pb-18">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={scene?.id} initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={still ? undefined : { opacity: 0 }} transition={{ duration: 0.16 }} className={cn('relative overflow-hidden rounded-2xl border bg-paper shadow-sm', slide ? 'w-[min(100cqw,calc(100cqh*1.7777))]' : 'flex size-full')}>
            {slide ? <SlideCanvas content={slide} live cover={index === 0} spotlight={light} how={mark ? undefined : how} laser={laser} onElement={pointer ? (id) => setMark(mark === id ? null : id) : undefined} className={pointer ? 'cursor-crosshair' : ''}>{board}</SlideCanvas> : stage}
          </motion.div>
        </AnimatePresence>
        <div className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2">{bar}</div>
      </div>
      {dock}
    </div>
  );
  const making = course.scenes.filter((s) => s.status === 'pending').length;

  return (
    <div ref={root} style={toneVar(coverOf(course))} className="flex h-dvh flex-col bg-workspace">
      {!full && (
        <header className="dark flex h-13 shrink-0 items-center bg-night sm:gap-1 px-2 text-foreground sm:px-3">
          <Button variant="ghost" size="icon-sm" asChild><Link href="/" aria-label={t('Back to lessons')}><ArrowLeftIcon className="rtl:rotate-180" /></Link></Button>
          <h1 className="line-clamp-2 min-w-0 flex-1 px-1 text-sm leading-tight font-bold tracking-tight sm:text-base">{course.title}</h1>
          {making > 0 && <span className="flex items-center gap-2 px-2 text-xs whitespace-nowrap text-muted-foreground"><Spinner className="size-3.5" /> <span className="max-sm:sr-only">{making === 1 ? t('1 page left to write') : t('{n} pages left to write', { n: making })}</span></span>}
          {!finished && <Button variant="ghost" size="sm" className="max-md:min-w-11" onClick={() => { usePlayer.getState().pause(); setMake('add'); }} aria-label={t('Add something to do')}><PlusIcon /> <span className="max-sm:hidden">{t('Add')}</span></Button>}
          {wide && <Button variant="ghost" size="sm" onClick={() => { usePlayer.getState().pause(); setEditing(true); }} disabled={making > 0}><PencilIcon /> {t('Edit')}</Button>}
          <span className="max-sm:hidden"><ExportMenu course={course} /></span>
          <Button variant="ghost" size="icon-sm" onClick={() => useUi.setState({ pocket: true })} aria-label={t('Formula Pocket')}><BookmarkIcon /></Button>
          {phone && <CalculatorButton />}
          <LanguageMenu className="max-sm:w-11 max-sm:[&>span]:hidden" />
          <span className="max-sm:hidden"><ThemeButton /></span>
          {wide && <Button variant="ghost" size="icon-sm" onClick={() => setSide(!side)} aria-pressed={side} aria-label={t('Notes and chat')}><PanelRightIcon className="rtl:rotate-180" /></Button>}
        </header>
      )}
      {finished ? (
        <div className="min-h-0 flex-1 overflow-y-auto"><Completion course={course} /></div>
      ) : phone ? (
        <Phone {...{ course, scene, index, goTo, tab, setTab, onAsk, bar, dock }}>
          {slide ? <div className="relative grid">{board ? <div className="relative aspect-[1000/562.5] w-full">{board}</div> : <SlideFlow content={slide} cover={index === 0} spotlight={light} laser={laser} />}</div> : stage}
        </Phone>
      ) : !wide && !full ? (
        <Phone {...{ course, scene, index, goTo, tab, setTab, onAsk, bar, dock }} room={room} />
      ) : (
        <div className={cn('grid min-h-0 flex-1', wide && !full ? (side ? 'grid-cols-[176px_1fr_340px] xl:grid-cols-[200px_1fr_372px]' : 'grid-cols-[176px_1fr] xl:grid-cols-[200px_1fr]') : 'grid-cols-1')}>
          {wide && !full && <PageList scenes={course.scenes} index={index} onPick={(i) => goTo(i)} className="border-e bg-background" />}
          {room}
          {wide && !full && side && (
            <Tabs value={tab === 'chat' ? 'chat' : 'notes'} onValueChange={setTab} className="min-h-0 gap-0 border-s bg-background">
              <TabsList className="mx-3 mt-3 w-auto self-stretch"><TabsTrigger value="notes">{t('Notes')}</TabsTrigger><TabsTrigger value="chat">{t('Chat')}</TabsTrigger></TabsList>
              <TabsContent value="notes" className="min-h-0"><Notes scene={scene} roles={course.roles} sources={course.sources} className="h-full" /></TabsContent>
              <TabsContent value="chat" className="flex min-h-0"><ClassChat roles={course.roles} onAsk={onAsk} className="flex-1" /></TabsContent>
            </Tabs>
          )}
        </div>
      )}
      {make && <MakeDialog course={course} index={index} mode={make} onClose={() => setMake(null)} />}
      {status === 'idle' && <span className="sr-only" role="status">{t('Page {n}', { n: index + 1 })}: {scene?.title}</span>}
    </div>
  );
}

interface PhoneProps { course: Course; scene?: Course['scenes'][number]; index: number; goTo: (i: number) => void; tab: string; setTab: (v: string) => void; onAsk: (text: string) => void; bar: React.ReactNode; dock: React.ReactNode; room?: React.ReactNode; children?: React.ReactNode }
/** Without room for side panels, everything is a tab. On a phone the page scrolls and the class stays at the bottom. */
function Phone({ course, scene, index, goTo, tab, setTab, onAsk, bar, dock, room, children }: PhoneProps) {
  const t = useT();
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollTo(0, 0); }, [index]);
  return (
    <Tabs value={tab} onValueChange={setTab} className="min-h-0 flex-1 gap-0">
      <TabsList variant="line" className="h-11 w-full shrink-0 justify-start border-b bg-background px-2">
        {[['class', t('Class')], ['pages', t('Pages')], ['notes', t('Notes')], ['chat', t('Chat')]].map(([v, l]) => <TabsTrigger key={v} value={v}>{l}</TabsTrigger>)}
      </TabsList>
      <TabsContent value="class" className="flex min-h-0 flex-1 flex-col">
        {room ?? <>
          <div ref={top} className="min-h-0 flex-1 overflow-y-auto scroll-thin bg-paper [&>*]:min-h-full">{children}</div>
          <div className="flex shrink-0 justify-center border-t bg-card pt-2">{bar}</div>
          <div className="shrink-0 [&>section]:border-t-0">{dock}</div>
        </>}
      </TabsContent>
      <TabsContent value="pages" className="min-h-0 flex-1"><PageList scenes={course.scenes} index={index} onPick={(i) => { goTo(i); setTab('class'); }} className="h-full max-md:[&>li]:mx-auto max-md:[&>li]:max-w-sm md:grid md:grid-cols-3 md:content-start md:gap-3 md:space-y-0 md:p-4" /></TabsContent>
      <TabsContent value="notes" className="min-h-0 flex-1 bg-background"><Notes scene={scene} roles={course.roles} sources={course.sources} className="h-full" /></TabsContent>
      <TabsContent value="chat" className="flex min-h-0 flex-1 bg-background"><ClassChat roles={course.roles} onAsk={onAsk} className="flex-1" /></TabsContent>
    </Tabs>
  );
}
