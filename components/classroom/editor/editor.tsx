'use client';
import { produce, type Draft } from 'immer';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { BarChart3Icon, CheckIcon, Code2Icon, CopyPlusIcon, HeartPulseIcon, ImageIcon, ListChecksIcon, MinusIcon, PresentationIcon, Redo2Icon, SigmaIcon, SquareIcon, StarIcon, StickyNoteIcon, TableIcon, Trash2Icon, TypeIcon, Undo2Icon, UsersIcon, VideoIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { Course, Scene, SlideElement } from '@/types';
import { RosterEditor } from '@/components/app/roster-editor';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { makeImage, useHasAi } from '@/lib/api';
import { isDrawn } from '@/lib/content/svg';
import { shrinkImage } from '@/lib/files';
import { useT } from '@/lib/i18n';
import { coverOf, toneVar } from '@/lib/tone';
import { newId } from '@/lib/storage/db';
import { useLibrary } from '@/stores/library';
import { Thumb } from '../page-list';
import { SlideCanvas, u, WIDTH } from '../slide-view';
import { DrawDialog } from './draw-dialog';
import { checkCourse, type Finding } from './health';
import { Inspector } from './inspector';
import { QuizEditor } from './quiz-editor';
import { Timeline } from './timeline';

/** Undo and redo. Typing in one box counts as one change. */
function useHistory(start: Course) {
  const [state, setState] = useState({ past: [] as Course[], now: start, next: [] as Course[] });
  const last = useRef({ key: '', at: 0 });
  const change = useCallback((recipe: (d: Draft<Course>) => void, key = '') => {
    const join = !!key && last.current.key === key && Date.now() - last.current.at < 900;
    last.current = { key, at: Date.now() };
    setState((s) => {
      const now = produce(s.now, recipe);
      return now === s.now ? s : { past: join ? s.past : [...s.past.slice(-60), s.now], now, next: [] };
    });
  }, []);
  const undo = useCallback(() => setState((s) => (s.past.length ? { past: s.past.slice(0, -1), now: s.past.at(-1)!, next: [s.now, ...s.next] } : s)), []);
  const redo = useCallback(() => setState((s) => (s.next.length ? { past: [...s.past, s.now], now: s.next[0], next: s.next.slice(1) } : s)), []);
  return { ...state, change, undo, redo };
}
type NewElement = SlideElement extends infer E ? (E extends { id: string } ? Omit<E, 'id'> : never) : never;
const START: Record<string, NewElement> = {
  text: { type: 'text', x: 120, y: 200, w: 420, h: 80, text: 'New text', size: 26 },
  formula: { type: 'formula', x: 250, y: 220, w: 400, h: 90, tex: 'y = mx + c', size: 40, tone: 'primary' },
  table: { type: 'table', x: 150, y: 180, w: 420, h: 150, rows: [['x', 'y'], ['1', '3'], ['2', '5']] },
  chart: { type: 'chart', x: 200, y: 150, w: 440, h: 280, chart: 'bar', data: [{ name: 'A', value: 4 }, { name: 'B', value: 7 }, { name: 'C', value: 5 }] },
  shape: { type: 'shape', x: 300, y: 200, w: 200, h: 120, shape: 'rect', tone: 'primary', filled: true },
  card: { type: 'card', x: 120, y: 200, w: 300, h: 160, title: 'New card', text: 'Say one thing here.', icon: 'bulb', tone: 'primary', look: 'soft' },
  icon: { type: 'icon', x: 420, y: 200, w: 120, h: 120, name: 'star', tone: 'amber', plate: 'soft' },
  line: { type: 'line', x: 300, y: 300, w: 300, h: 0, tone: 'ink', arrow: true },
  video: { type: 'video', x: 200, y: 120, w: 480, h: 270, src: '', title: 'Video' },
  audio: { type: 'audio', x: 250, y: 250, w: 500, h: 60, src: '', title: 'Audio' },
  code: { type: 'code', x: 120, y: 140, w: 500, h: 130, lang: 'js', code: 'const mean = total / count;' },
  diagram: { type: 'diagram', x: 150, y: 120, w: 700, h: 120, source: 'flowchart LR\n  A[Read] --> B[Plan] --> C[Solve] --> D[Check]' },
};
const HANDLES = [['nw', 0, 0], ['ne', 1, 0], ['sw', 0, 1], ['se', 1, 1], ['e', 1, 0.5], ['s', 0.5, 1]] as const;

export function Editor({ course, index, onDone }: { course: Course; index: number; onDone: (index: number) => void }) {
  const t = useT();
  const { now, past, next, change, undo, redo } = useHistory(course);
  const [page, setPage] = useState(index);
  const [picked, setPicked] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [roster, setRoster] = useState(false);
  const [health, setHealth] = useState<Finding[] | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [drawing, setDrawing] = useState<'new' | 'change' | null>(null);
  const canPaint = useHasAi('image');
  const stage = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const scene = now.scenes[Math.min(page, now.scenes.length - 1)];
  const slide = scene.content?.type === 'slide' ? scene.content : null;
  const element = slide?.elements.find((e) => e.id === picked);

  const latest = useRef(now);
  useEffect(() => {
    latest.current = now;
    if (now === course) return;
    const timer = setTimeout(() => void useLibrary.getState().save(now), 500);
    return () => clearTimeout(timer);
  }, [now, course]);
  const done = () => { void useLibrary.getState().save(latest.current); onDone(page); };

  const edit = (recipe: (s: Draft<Scene>) => void, key?: string) => change((d) => recipe(d.scenes[page]), key && `${page}-${key}`);
  const editSlide = (recipe: (e: Draft<SlideElement>[]) => void, key?: string) => edit((s) => { if (s.content?.type === 'slide') recipe(s.content.elements); }, key);
  const patch = (p: Partial<SlideElement>, key = Object.keys(p).join()) => editSlide((list) => { const e = list.find((x) => x.id === picked); if (e) Object.assign(e, p); }, `${picked}-${key}`);
  /** New parts go into the first free space, so they never land on top of what is there. */
  const place = (e: NewElement): NewElement => {
    const taken = slide?.elements ?? [];
    const free = (x: number, y: number) => taken.every((o) => x >= o.x + o.w || x + e.w <= o.x || y >= o.y + o.h || y + e.h <= o.y);
    for (const x of [e.x, 56, 944 - e.w]) for (let y = 120; y + e.h <= 550; y += 10) if (free(x, y)) return { ...e, x, y };
    const shift = 20 * (taken.length % 6);
    return { ...e, x: Math.min(e.x + shift, 1000 - e.w), y: Math.min(e.y + shift, 562 - e.h) };
  };
  const add = (part: NewElement) => { const e = place(part); const id = newId('e'); editSlide((list) => { list.push({ ...e, id } as Draft<SlideElement>); }); setPicked(id); };
  const remove = () => { editSlide((list) => { const i = list.findIndex((e) => e.id === picked); if (i >= 0) list.splice(i, 1); }); setPicked(null); };
  const go = (i: number) => { setPage(i); setPicked(null); setStep(null); };
  const addPage = (type: 'slide' | 'quiz') => {
    const fresh: Scene = { id: newId('s'), title: t('New page'), points: [], status: 'ready', topic: now.topic, actions: [], content: type === 'slide' ? { type, background: 'paper', elements: [{ id: 'title', type: 'text', x: 56, y: 40, w: 888, h: 60, text: t('New page'), size: 44, weight: 700 }] } : { type, questions: [] } };
    change((d) => { d.scenes.splice(page + 1, 0, fresh as Draft<Scene>); });
    go(page + 1);
  };
  const addImage = async (f?: File) => {
    if (!f) return;
    try {
      add({ type: 'image', x: 300, y: 130, w: 400, h: 300, src: await shrinkImage(f, 1400), alt: '' });
    } catch (e) { toast.error(e instanceof Error ? t(e.message) : t('That picture could not be opened.')); }
  };
  const drawImage = async () => {
    setBusy(true);
    try {
      add({ type: 'image', x: 300, y: 130, w: 400, h: 300, src: await makeImage(`A clear, simple teaching picture for the slide "${scene.title}". ${scene.points.join(' ')} No text in the picture.`), alt: scene.title });
    } catch (e) { toast.error(e instanceof Error ? t(e.message) : t('The picture could not be made.')); }
    setBusy(false);
  };

  const press = (e: PointerEvent, id: string, mode: string) => {
    e.preventDefault();
    e.stopPropagation();
    setPicked(id);
    stage.current?.focus();
    const el = slide!.elements.find((x) => x.id === id)!;
    const unit = WIDTH / stage.current!.getBoundingClientRect().width;
    const from = { x: e.clientX, y: e.clientY };
    const key = `drag-${id}-${e.timeStamp}`;
    const move = (m: globalThis.PointerEvent) => {
      const dx = Math.round((m.clientX - from.x) * unit);
      const dy = Math.round((m.clientY - from.y) * unit);
      if (!dx && !dy) return;
      const box = { x: el.x, y: el.y, w: el.w, h: el.h };
      if (mode === 'move') Object.assign(box, { x: el.x + dx, y: el.y + dy });
      if (mode.includes('e')) box.w = Math.max(8, el.w + dx);
      if (mode === 's' || mode === 'se' || mode === 'sw') box.h = Math.max(el.type === 'line' ? 0 : 8, el.h + dy);
      if (mode === 'nw' || mode === 'sw') { box.w = Math.max(8, el.w - dx); box.x = el.x + el.w - box.w; }
      if (mode === 'nw' || mode === 'ne') { box.h = Math.max(8, el.h - dy); box.y = el.y + el.h - box.h; }
      editSlide((list) => { Object.assign(list.find((x) => x.id === id)!, box); }, key);
    };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };
  const keys = (e: KeyboardEvent) => {
    if (!element) return;
    const by = e.shiftKey ? 20 : 4;
    const step2 = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[e.key];
    if (step2) { e.preventDefault(); patch({ x: element.x + step2[0], y: element.y + step2[1] }, 'nudge'); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(); }
    if (e.key === 'Escape') setPicked(null);
  };
  useEffect(() => {
    const on = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || /INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) return;
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [undo, redo]);

  const tool = (Icon: typeof TypeIcon, label: string, run: () => void) => (
    <Tooltip key={label}><TooltipTrigger asChild><Button variant="ghost" size="icon-sm" onClick={run} aria-label={label} disabled={!slide}><Icon /></Button></TooltipTrigger><TooltipContent>{label}</TooltipContent></Tooltip>
  );
  return (
    <div style={toneVar(coverOf(now))} className="flex h-dvh flex-col bg-background">
      <header className="flex h-13 shrink-0 items-center gap-1 border-b px-3">
        <Input value={now.title} onChange={(e) => change((d) => { d.title = e.target.value; }, 'course-title')} aria-label={t('Lesson title')} className="me-2 h-8 w-64 border-transparent bg-transparent font-medium shadow-none hover:border-input" />
        {tool(TypeIcon, t('Text'), () => add(START.text))}
        {tool(SigmaIcon, t('Formula'), () => add(START.formula))}
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={t('Picture')} disabled={!slide || busy}><ImageIcon /></Button></DropdownMenuTrigger>
          <DropdownMenuContent><DropdownMenuItem onSelect={() => file.current?.click()}>{t('Choose a picture')}</DropdownMenuItem><DropdownMenuItem onSelect={() => setDrawing('new')}>{t('Draw with code')}</DropdownMenuItem>{canPaint && <DropdownMenuItem onSelect={() => void drawImage()}>{t('Paint one with AI')}</DropdownMenuItem>}{element?.type === 'image' && isDrawn(element.src) && <DropdownMenuItem onSelect={() => setDrawing('change')}>{t('Change the picture')}</DropdownMenuItem>}</DropdownMenuContent>
        </DropdownMenu>
        {tool(TableIcon, t('Table'), () => add(START.table))}
        {tool(BarChart3Icon, t('Chart'), () => add(START.chart))}
        {tool(StickyNoteIcon, t('Card'), () => add({ ...START.card, title: t('New card'), text: t('Say one thing here.') } as NewElement))}
        {tool(StarIcon, t('Icon'), () => add(START.icon))}
        {tool(SquareIcon, t('Shape'), () => add(START.shape))}
        {tool(MinusIcon, t('Line'), () => add(START.line))}
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={t('Video or sound')} disabled={!slide}><VideoIcon /></Button></DropdownMenuTrigger>
          <DropdownMenuContent><DropdownMenuItem onSelect={() => add(START.video)}>{t('Video')}</DropdownMenuItem><DropdownMenuItem onSelect={() => add(START.audio)}>{t('Sound')}</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={t('Code or diagram')} disabled={!slide}><Code2Icon /></Button></DropdownMenuTrigger>
          <DropdownMenuContent><DropdownMenuItem onSelect={() => add(START.code)}>{t('Code')}</DropdownMenuItem><DropdownMenuItem onSelect={() => add(START.diagram)}>{t('Diagram')}</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
        <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { void addImage(e.target.files?.[0]); e.target.value = ''; }} />
        <span className="mx-1 h-5 w-px bg-border" />
        <Button variant="ghost" size="icon-sm" onClick={undo} disabled={!past.length} aria-label={t('Undo')} title={t('Undo')}><Undo2Icon /></Button>
        <Button variant="ghost" size="icon-sm" onClick={redo} disabled={!next.length} aria-label={t('Redo')} title={t('Redo')}><Redo2Icon /></Button>
        <div className="ms-auto flex gap-1.5">
          <Button variant="ghost" size="sm" onClick={() => setRoster(true)}><UsersIcon /> {t('Class')}</Button>
          <Button variant="ghost" size="sm" onClick={() => setHealth(checkCourse(now))}><HeartPulseIcon /> {t('Check lesson')}</Button>
          <Button size="sm" onClick={done}><CheckIcon /> {t('Done')}</Button>
        </div>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[180px_1fr_270px]">
        <aside className="flex min-h-0 flex-col border-e bg-card">
          <ol className="flex-1 space-y-3 overflow-y-auto scroll-thin p-3">
            {now.scenes.map((s, i) => (
              <li key={s.id} draggable onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag !== null && drag !== i) { change((d) => { d.scenes.splice(i, 0, ...d.scenes.splice(drag, 1)); }); go(i); } setDrag(null); }}>
                <button type="button" onClick={() => go(i)} aria-label={s.title} aria-current={i === page ? 'page' : undefined} className="block w-full overflow-hidden rounded-md border outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:border-brand aria-[current=page]:ring-1 aria-[current=page]:ring-brand"><Thumb scene={s} cover={!i} /></button>
                <p className="truncate px-0.5 pt-1 text-xs text-muted-foreground">{i + 1}. {s.title}</p>
              </li>
            ))}
          </ol>
          <div className="flex gap-1 border-t p-2">
            <Button variant="ghost" size="icon-sm" onClick={() => addPage('slide')} aria-label={t('Add a slide')} title={t('Add a slide')}><PresentationIcon /></Button>
            <Button variant="ghost" size="icon-sm" onClick={() => addPage('quiz')} aria-label={t('Add a quiz')} title={t('Add a quiz')}><ListChecksIcon /></Button>
            <Button variant="ghost" size="icon-sm" onClick={() => { change((d) => { d.scenes.splice(page + 1, 0, { ...structuredClone(now.scenes[page]), id: newId('s') } as Draft<Scene>); }); go(page + 1); }} aria-label={t('Copy page')} title={t('Copy page')}><CopyPlusIcon /></Button>
            <Button variant="ghost" size="icon-sm" className="ms-auto text-destructive" disabled={now.scenes.length < 2} onClick={() => { change((d) => { d.scenes.splice(page, 1); }); go(Math.max(0, page - 1)); }} aria-label={t('Delete page')} title={t('Delete page')}><Trash2Icon /></Button>
          </div>
        </aside>
        <main className="flex min-h-0 min-w-0 flex-col">
          <div className="min-h-0 flex-1 overflow-auto scroll-thin bg-workspace p-6">
            <Input value={scene.title} onChange={(e) => edit((s) => { s.title = e.target.value; }, 'title')} aria-label={t('Page title')} className="mx-auto mb-3 block h-8 max-w-4xl border-transparent bg-transparent text-sm shadow-none hover:border-input" />
            {slide && (
              <div ref={stage} role="group" tabIndex={0} onKeyDown={keys} onPointerDown={() => setPicked(null)} aria-label={t('Slide')} className="relative mx-auto w-full max-w-4xl rounded-lg border shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
                <div inert className="overflow-hidden rounded-lg"><SlideCanvas content={slide} cover={page === 0} /></div>
                <div className="@container absolute inset-0" dir="ltr">
                  {slide.elements.map((e) => (
                    <div key={e.id} onPointerDown={(x) => press(x, e.id, 'move')} className={`absolute cursor-move ${e.id === picked ? 'outline-2 outline-brand' : 'hover:outline-1 hover:outline-brand/50'}`} style={{ left: u(e.x), top: u(e.y), width: u(e.w), height: `max(${u(e.h)}, 10px)` }}>
                      {e.id === picked && HANDLES.map(([mode, x, y]) => <span key={mode} onPointerDown={(p) => press(p, e.id, mode)} className="absolute size-2.5 -translate-1/2 rounded-sm border border-brand bg-background" style={{ left: `${x * 100}%`, top: `${y * 100}%`, cursor: `${mode}-resize` }} />)}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {scene.content?.type === 'quiz' && <QuizEditor content={scene.content} topic={scene.topic} onChange={(c) => edit((s) => { s.content = c as Draft<typeof c>; }, 'quiz')} />}
            {scene.content?.type === 'interactive' && <div className="mx-auto max-w-xl space-y-3 rounded-lg border bg-card p-5"><p className="text-sm text-muted-foreground">{t('You can change what students are asked to do with this model.')}</p>{(['challenge', 'tip'] as const).map((k) => <Input key={k} value={scene.content?.type === 'interactive' ? scene.content[k] : ''} aria-label={t(k === 'tip' ? 'Tip' : 'Challenge')} onChange={(e) => edit((s) => { if (s.content?.type === 'interactive') s.content[k] = e.target.value; }, k)} />)}</div>}
            {scene.content?.type === 'code' && <div className="mx-auto max-w-xl space-y-3 rounded-lg border bg-card p-5"><p className="text-sm text-muted-foreground">{t('You can change the task and the code students start with.')}</p><Input value={scene.content.goal} aria-label={t('Task')} onChange={(e) => edit((s) => { if (s.content?.type === 'code') s.content.goal = e.target.value; }, 'goal')} /><Textarea rows={12} dir="ltr" value={scene.content.starter} aria-label={t('Code')} className="font-mono text-[13px]" onChange={(e) => edit((s) => { if (s.content?.type === 'code') { s.content.starter = e.target.value; delete s.content.draft; } }, 'starter')} /></div>}
            {scene.content?.type === 'pbl' && <div className="mx-auto max-w-xl rounded-lg border bg-card p-5"><Input value={scene.content.brief} aria-label={t('Project brief')} onChange={(e) => edit((s) => { if (s.content?.type === 'pbl') s.content.brief = e.target.value; }, 'brief')} /></div>}
          </div>
          {scene.content && <Timeline actions={scene.actions} roles={now.roles} content={scene.content} selected={step} onSelect={(id) => { setStep(id); const a = scene.actions.find((x) => x.id === id); if (a && 'elementId' in a) setPicked(a.elementId); }} onChange={(actions) => edit((s) => { s.actions = actions as Draft<typeof actions>; }, 'timeline')} />}
        </main>
        <aside className="min-h-0 overflow-y-auto scroll-thin border-s bg-card">
          {slide && <Inspector key={picked} content={slide} element={element} onContent={(p) => edit((s) => { if (s.content?.type === 'slide') Object.assign(s.content, p); })} onChange={patch} onCopy={() => element && add({ ...element, x: element.x + 24, y: element.y + 24 })} onDelete={remove} onOrder={(up) => editSlide((list) => { const i = list.findIndex((e) => e.id === picked); const to = i + (up ? 1 : -1); if (to >= 0 && to < list.length) [list[i], list[to]] = [list[to], list[i]]; })} />}
        </aside>
      </div>
      {drawing && (
        <DrawDialog
          lesson={now.title} start={scene.title} old={drawing === 'change' && element?.type === 'image' ? element : undefined} onClose={() => setDrawing(null)}
          onDone={({ src, alt }) => { if (drawing === 'change') patch({ src, alt }); else add({ type: 'image', x: 330, y: 130, w: 340, h: 340, src, alt }); setDrawing(null); }}
        />
      )}
      <Dialog open={roster} onOpenChange={setRoster}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto scroll-thin sm:max-w-2xl"><DialogHeader><DialogTitle>{t('Who is in this class')}</DialogTitle><DialogDescription>{t('These names and characters are used in this lesson only.')}</DialogDescription></DialogHeader><RosterEditor roles={now.roles} onChange={(id, p) => change((d) => { Object.assign(d.roles.find((r) => r.id === id)!, p); }, `role-${id}`)} /></DialogContent>
      </Dialog>
      <Dialog open={!!health} onOpenChange={(o) => !o && setHealth(null)}>
        <DialogContent className="max-h-[80dvh] overflow-y-auto scroll-thin">
          <DialogHeader><DialogTitle>{t('Lesson check')}</DialogTitle><DialogDescription>{health?.length ? t('{n} things to look at.', { n: health.length }) : t('Nothing is broken. Every pointer, answer and page is in order.')}</DialogDescription></DialogHeader>
          {!!health?.length && <ul className="divide-y">{health.map((f, i) => <li key={i}><button type="button" onClick={() => { go(f.page); setHealth(null); }} className="flex w-full gap-3 py-2.5 text-start text-sm outline-none hover:text-brand focus-visible:underline"><span className="w-14 shrink-0 text-muted-foreground">{t('Page {n}', { n: f.page + 1 })}</span>{t(f.text, f.vars)}</button></li>)}</ul>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
