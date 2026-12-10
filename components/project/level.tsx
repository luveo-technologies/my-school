'use client';
/** One level of a project, played from the first task to the stars. A task that went wrong comes back at the end. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { CameraIcon, CheckIcon, FileUpIcon, StarIcon, Trash2Icon, XIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import { cn } from 'cn';
import type { Project, QuestLevel, QuestProgress, QuestProof, QuestTask } from '@/types';
import { MicButton } from '@/components/app/mic-button';
import { isRight, NO_REPLY, type Draft } from '@/components/classroom/quiz-view';
import { MathInput } from '@/components/maths/math-input';
import { Rich } from '@/components/maths/math-text';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { checkWork, useHasAi } from '@/lib/api';
import { shrinkImage, splitDataUrl } from '@/lib/files';
import { useT } from '@/lib/i18n';
import { seeded, shuffled } from '@/lib/math/generators';
import { starsFor, taskPoints } from '@/lib/project/quest';

type Files = NonNullable<QuestProof['files']>;
type Value = { pick?: number; order?: string[]; bins?: (0 | 1 | undefined)[]; word?: string; pairs?: number[]; ticks?: boolean[]; text?: string; files?: Files; own?: boolean[]; reply?: Draft };
interface Verdict { ok: boolean; title: string; note?: string; good?: string[]; fix?: string[]; skip?: boolean }
const count = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
const seedOf = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
const RIGHT = ['Right!', 'Well done!', 'Yes, that is it!', 'You know this!'];

export function LevelPlayer({ project, level, onSave, onDone, onClose, onAnswer, back }: { /** The words of the second button at the end. */ back?: string; project: Pick<Project, 'id' | 'title' | 'brief' | 'quest'>; level: QuestLevel; /** Called once for each task, with the first answer. */ onAnswer?: (task: QuestTask, ok: boolean) => void; onSave: (change: (p: QuestProgress) => Partial<QuestProgress>) => void; onDone: (stars: 1 | 2 | 3, xp: number, next: boolean) => void; onClose: () => void }) {
  const t = useT();
  const hasAi = useHasAi();
  const saved = project.quest!;
  const [queue, setQueue] = useState(() => level.tasks.map((_, i) => i));
  const [passed, setPassed] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [round, setRound] = useState(0);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [checking, setChecking] = useState(false);
  const [self, setSelf] = useState(false);
  const [tries, setTries] = useState(0);
  const [unread, setUnread] = useState(false);
  const told = useRef(new Set<string>());
  const wrongs = useRef(new Map<string, number>());
  const task = level.tasks[queue[0]] as QuestTask | undefined;
  const start = (x: QuestTask | undefined): Value => (!x ? {} : { ticks: saved.ticks[x.id], text: saved.writing[x.id] ?? saved.proofs[x.id]?.text ?? '', files: saved.proofs[x.id]?.files });
  const [value, setValue] = useState<Value>(() => start(task));
  const change = (v: Value) => {
    setUnread(false);
    setValue((old) => ({ ...old, ...v }));
    if (task && v.ticks) onSave((p) => ({ ticks: { ...p.ticks, [task.id]: v.ticks! } }));
    if (task && v.text !== undefined && task.kind === 'write') onSave((p) => ({ writing: { ...p.writing, [task.id]: v.text! } }));
  };
  const total = level.tasks.length;
  const ready = !!task && (
    task.kind === 'choose' ? value.pick !== undefined
      : task.kind === 'ask' ? !!(value.reply?.picked.length || value.reply?.text.trim())
      : task.kind === 'match' ? value.pairs?.length === task.pairs.length
      : task.kind === 'order' ? value.order?.length === task.items.length
      : task.kind === 'sort' ? task.items.every((_, i) => value.bins?.[i] !== undefined)
      : task.kind === 'fill' ? !!value.word
      : task.kind === 'do' ? task.steps.every((_, i) => value.ticks?.[i])
      : self ? task.looksFor.some((_, i) => value.own?.[i])
      : task.kind === 'write' ? count(value.text ?? '') >= Math.min(8, task.words)
      : !!value.files?.length);
  const right = () => {
    if (!task) return true;
    if (task.kind === 'ask') return isRight(task.q, value.reply ?? NO_REPLY);
    if (task.kind === 'choose') return !!task.options[value.pick!]?.right;
    if (task.kind === 'order') return task.items.every((x, i) => x === value.order?.[i]);
    if (task.kind === 'sort') return task.items.every((x, i) => x.bin === value.bins?.[i]);
    if (task.kind === 'fill') return value.word === task.answer;
    return true;
  };
  const answer = (x: QuestTask) => (x.kind === 'ask' ? (x.q.kind === 'short' ? x.q.answer ?? '' : x.q.options!.filter((o) => x.q.correct!.includes(o.id)).map((o) => o.text).join(', ')) : x.kind === 'choose' ? x.options.find((o) => o.right)!.text : x.kind === 'fill' ? x.answer : x.kind === 'order' ? x.items.map((s, i) => `${i + 1}. ${s}`).join('  ') : x.kind === 'sort' ? x.bins.map((b, n) => `${b}: ${x.items.filter((i) => i.bin === n).map((i) => i.text).join(', ')}`).join('  ·  ') : '');
  const keep = (proof: QuestProof) => onSave((p) => ({ proofs: { ...p.proofs, [task!.id]: proof } }));

  const check = async () => {
    if (!task || !ready || checking) return;
    if (task.kind === 'write' || task.kind === 'upload') {
      const text = task.kind === 'write' ? value.text ?? '' : [value.text?.trim(), ...(value.files ?? []).filter((f) => f.mime.startsWith('text/')).map((f) => `${f.name}:\n${f.data}`)].filter(Boolean).join('\n\n').slice(0, 12_000);
      if (self) {
        const got = task.looksFor.filter((_, i) => value.own?.[i]);
        const fix = task.looksFor.filter((_, i) => !value.own?.[i]);
        const ok = got.length * 2 >= task.looksFor.length;
        keep({ ...(value.text ? { text: value.text } : {}), ...(value.files ? { files: value.files } : {}), by: 'student', ok, good: got, fix, at: Date.now() });
        setVerdict({ ok, title: ok ? 'Saved. You checked it yourself.' : 'Not finished yet', fix, skip: !ok && tries > 0 });
        if (!ok) { setMistakes((n) => n + 1); setTries((n) => n + 1); }
        return;
      }
      setChecking(true);
      const photos = (value.files ?? []).filter((f) => f.mime.startsWith('image/')).slice(0, 3).map(({ mime, data }) => ({ mime, data }));
      const r = await checkWork({ project: project.title, brief: project.brief, task: task.prompt, looksFor: task.looksFor, text, images: photos });
      setChecking(false);
      if (!r) { setSelf(true); if (hasAi) toast(t('The AI could not look at it, so you check it with the list.')); return; }
      keep({ ...(value.text ? { text: value.text } : {}), ...(value.files ? { files: value.files } : {}), by: 'ai', ok: r.ok, good: r.good, fix: r.fix, say: r.say, at: Date.now() });
      setVerdict({ ok: r.ok, title: r.ok ? 'Your work is accepted' : 'Not yet. Make it a little better', note: r.say, good: r.good, fix: r.fix, skip: !r.ok && tries > 0 });
      if (!r.ok) { setMistakes((n) => n + 1); setTries((n) => n + 1); }
      return;
    }
    const ok = right();
    if (ok === null) { setUnread(true); return; }
    if (!told.current.has(task.id)) { told.current.add(task.id); onAnswer?.(task, ok); }
    if (!ok) setMistakes((n) => n + 1);
    const why = ok ? task.why : (task.kind === 'choose' ? task.options[value.pick!].why : undefined) ?? task.why;
    setVerdict({ ok, title: ok ? (task.kind === 'do' ? 'Good work!' : RIGHT[(round + passed) % RIGHT.length]) : 'Not this time', note: [!ok && answer(task) ? `${t('The answer:')} ${answer(task)}` : '', why ?? ''].filter(Boolean).join('\n') });
  };
  const next = (force = false) => {
    if (!task || !verdict) return;
    const work = task.kind === 'write' || task.kind === 'upload';
    if (work && !verdict.ok && !force) { setVerdict(null); setSelf(false); return; }
    // Something that went wrong is asked again after the others, but not for ever.
    const failed = (wrongs.current.get(task.id) ?? 0) + (verdict.ok ? 0 : 1);
    wrongs.current.set(task.id, failed);
    const again = !verdict.ok && !work && failed < 3;
    const rest = again ? [...queue.slice(1), queue[0]] : queue.slice(1);
    if (!again) setPassed((n) => n + 1);
    setQueue(rest);
    setValue(rest.length ? start(level.tasks[rest[0]]) : {});
    setVerdict(null); setSelf(false); setTries(0); setRound((n) => n + 1);
  };
  const press = useRef({ check, next, verdict, ready });
  useEffect(() => { press.current = { check, next, verdict, ready }; });
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      // On a chosen answer, Enter checks it.
      if (e.key !== 'Enter' || /^(TEXTAREA|INPUT|A)$/.test(el.tagName) || (el.tagName === 'BUTTON' && !(el.getAttribute('aria-checked') === 'true' && press.current.ready))) return;
      e.preventDefault();
      if (press.current.verdict) press.current.next(); else void press.current.check();
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
  const stars = starsFor(mistakes);
  const xp = level.tasks.reduce((n, x) => n + taskPoints(x), 0) - Math.min(20, mistakes * 2);
  if (!task) return <Finish level={level} stars={stars} xp={xp} onNext={() => onDone(stars, xp, true)} onPath={() => onDone(stars, xp, false)} back={back} />;
  const label = task.kind === 'do' ? t('I did it') : self ? t('Save my work') : task.kind === 'upload' ? (hasAi ? t('Check my work') : t('Go on')) : task.kind === 'write' ? (hasAi ? t('Check my answer') : t('Go on')) : task.kind === 'match' ? t('Go on') : t('Check');
  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="mx-auto flex w-full max-w-3xl items-center gap-4 px-4 pt-4">
        <Button variant="ghost" size="icon" className="rounded-full" onClick={onClose} aria-label={t('Leave this level')}><XIcon /></Button>
        <div className="h-4 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={passed} aria-valuemin={0} aria-valuemax={total} aria-label={t('Tasks done')}><div className="relative h-full rounded-full bg-[#22b07d] transition-[width] duration-500" style={{ width: `${Math.max(4, (passed / total) * 100)}%` }}><span className="absolute inset-x-2 top-1 h-1 rounded-full bg-white/35" /></div></div>
        <span className="text-sm font-semibold tabular-nums text-muted-foreground">{passed}/{total}</span>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto scroll-thin">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={`${round}-${task.id}`} initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28 }} transition={{ duration: 0.18 }} className="mx-auto flex min-h-full w-full max-w-2xl flex-col justify-center gap-6 px-4 py-6">
            <h1 className="text-2xl leading-snug font-extrabold tracking-tight sm:text-[28px]"><Prompt task={task} word={value.word} /></h1>
            {unread && <p role="status" className="text-warn-text">{t('I could not read that. Use the maths keys above.')}</p>}
            <Task task={task} value={value} change={change} locked={!!verdict} self={self} seed={seedOf(project.id + task.id) + round} onMiss={() => setMistakes((n) => n + 1)} onEnter={() => (verdict ? next() : void check())} />
          </motion.div>
        </AnimatePresence>
      </main>
      <footer className={cn('shrink-0 border-t-2 transition-colors', verdict ? (verdict.ok ? 'border-transparent bg-good-soft' : 'border-transparent bg-warn-soft') : 'bg-background')}>
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-x-5 gap-y-3 px-4 py-4" aria-live="polite">
          {verdict && (
            <div className={cn('flex min-w-0 flex-1 basis-72 items-start gap-3', verdict.ok ? 'text-good-text' : 'text-warn-text')}>
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-card', 'animate-in zoom-in-50')}>{verdict.ok ? <CheckIcon className="size-6" strokeWidth={3} /> : <XIcon className="size-6" strokeWidth={3} />}</span>
              <div className="max-h-44 min-w-0 space-y-1 overflow-y-auto scroll-thin"><p className="text-lg font-extrabold">{t(verdict.title)}</p>{verdict.note && <p className="text-[15px] whitespace-pre-line text-foreground"><Rich text={verdict.note} plain /></p>}<Lines items={verdict.good} mark="✓" /><Lines items={verdict.fix} mark="→" /></div>
            </div>
          )}
          <div className="ms-auto flex gap-2 max-sm:w-full">
            {verdict?.skip && <Button variant="ghost" size="lg" className="h-12 rounded-2xl" onClick={() => next(true)}>{t('Go on anyway')}</Button>}
            {verdict ? <Big good={verdict.ok} onClick={() => next()}>{!verdict.ok && (task.kind === 'write' || task.kind === 'upload') ? t('Make it better') : t('Go on')}</Big> : <Big good disabled={!ready || checking} onClick={() => void check()}>{checking && <Spinner />}{checking ? t('Looking at your work') : label}</Big>}
          </div>
        </div>
      </footer>
    </div>
  );
}
const Lines = ({ items, mark }: { items?: string[]; mark: string }) => (items?.length ? <ul className="space-y-0.5 text-[15px] text-foreground">{items.map((x) => <li key={x} className="flex gap-2"><span aria-hidden>{mark}</span><span className="bidi">{x}</span></li>)}</ul> : null);
/** The thick button of the levels. It goes down when it is pressed. */
export function Big({ good, className, ...props }: React.ComponentProps<'button'> & { good?: boolean }) {
  return <button type="button" {...props} className={cn('inline-flex h-12 min-w-40 items-center justify-center gap-2 rounded-2xl px-7 text-base font-extrabold text-white shadow-[0_4px_0_var(--edge)] outline-none transition-[transform,box-shadow] focus-visible:ring-3 focus-visible:ring-ring active:translate-y-1 active:shadow-none disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none max-sm:flex-1', good ? 'bg-[#138a5e] [--edge:#0b6243]' : 'bg-[#c2570c] [--edge:#8a3c06]', className)} />;
}
function Prompt({ task, word }: { task: QuestTask; word?: string }) {
  const [before, after] = task.kind === 'fill' ? task.prompt.split('___') : [task.prompt];
  if (after === undefined) return <Rich text={task.prompt} />;
  return <><Rich text={before} /><span className={cn('mx-1 inline-block min-w-24 border-b-3 px-2 text-center', word ? 'border-brand text-brand' : 'border-muted-foreground/50')}>{word ?? '\u00a0'}</span><Rich text={after} /></>;
}
const TILE = 'flex min-h-14 items-center gap-3 rounded-2xl border-2 bg-card px-4 py-3 text-start text-[17px] font-medium shadow-[0_3px_0_var(--border)] outline-none transition-[transform,box-shadow,border-color,background-color] focus-visible:ring-3 focus-visible:ring-ring enabled:hover:bg-accent enabled:active:translate-y-0.5 enabled:active:shadow-none';
const ON = 'border-brand bg-brand-soft shadow-[0_3px_0_var(--brand)]';
const GOOD = 'border-good bg-good-soft shadow-[0_3px_0_var(--color-good)]';
const BAD = 'border-warn bg-warn-soft shadow-[0_3px_0_var(--color-warn)]';

function Task({ task, value, change, locked, self, seed, onMiss, onEnter }: { task: QuestTask; value: Value; change: (v: Value) => void; locked: boolean; self: boolean; seed: number; onMiss: () => void; onEnter: () => void }) {
  const t = useT();
  const mix = useMemo(() => seeded(seed), [seed]);
  const shown = useMemo(() => {
    if (task.kind === 'choose') return shuffled(mix, task.options.map((_, i) => String(i)));
    if (task.kind === 'match') return shuffled(mix, task.pairs.map((_, i) => String(i)));
    if (task.kind === 'fill') return shuffled(mix, task.words);
    if (task.kind !== 'order') return [];
    const mixed = shuffled(mix, task.items);
    return mixed.every((x, i) => x === task.items[i]) ? [...mixed.slice(1), mixed[0]] : mixed;
  }, [task, mix]);
  if (task.kind === 'choose')
    return <div role="radiogroup" className="grid gap-3">{shown.map((k) => { const i = +k; const o = task.options[i]; return <button key={k} type="button" role="radio" aria-checked={value.pick === i} disabled={locked} onClick={() => change({ pick: i })} className={cn(TILE, value.pick === i && !locked && ON, locked && o.right && GOOD, locked && value.pick === i && !o.right && BAD)}><Rich text={o.text} /></button>; })}</div>;
  if (task.kind === 'ask') {
    const { q } = task;
    const reply = value.reply ?? NO_REPLY;
    if (q.kind === 'short') return <MathInput label={t('Your answer')} value={reply.text} onChange={(text) => { if (!locked) change({ reply: { ...reply, text } }); }} onEnter={onEnter} />;
    const many = q.kind === 'multiple';
    return <div role={many ? 'group' : 'radiogroup'} className="grid gap-3">{many && <p className="text-muted-foreground">{t('Choose every right answer')}</p>}{q.options!.map((o) => { const on = reply.picked.includes(o.id); const good = q.correct!.includes(o.id); return <button key={o.id} type="button" role={many ? 'checkbox' : 'radio'} aria-checked={on} disabled={locked} onClick={() => change({ reply: { ...reply, picked: many ? (on ? reply.picked.filter((x) => x !== o.id) : [...reply.picked, o.id]) : [o.id] } })} className={cn(TILE, on && !locked && ON, locked && good && GOOD, locked && on && !good && BAD)}><Rich text={o.text} /></button>; })}</div>;
  }
  if (task.kind === 'match') return <Match pairs={task.pairs} right={shown.map(Number)} done={value.pairs ?? []} onDone={(pairs) => change({ pairs })} onMiss={onMiss} locked={locked} />;
  if (task.kind === 'fill')
    return <div className="flex flex-wrap gap-3">{shown.map((w) => <button key={w} type="button" aria-pressed={value.word === w} disabled={locked} onClick={() => change({ word: w })} className={cn(TILE, 'min-h-12 py-2', value.word === w && !locked && ON, locked && w === task.answer && GOOD, locked && value.word === w && w !== task.answer && BAD)}>{w}</button>)}</div>;
  if (task.kind === 'order') {
    const picked = value.order ?? [];
    return (
      <div className="space-y-5">
        <ol className="space-y-2.5">{task.items.map((_, i) => <li key={i} className="flex items-center gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-sm font-bold tabular-nums">{i + 1}</span>{picked[i] ? <button type="button" disabled={locked} onClick={() => change({ order: picked.filter((x) => x !== picked[i]) })} className={cn(TILE, 'min-h-12 flex-1 py-2 animate-in zoom-in-95', !locked && ON, locked && (picked[i] === task.items[i] ? GOOD : BAD))}><Rich text={picked[i]} /></button> : <span className="h-12 flex-1 rounded-2xl border-2 border-dashed" />}</li>)}</ol>
        {picked.length < task.items.length && <><p className="text-sm text-muted-foreground">{t('Tap them in the right order.')}</p><div className="flex flex-wrap gap-2.5">{shown.filter((x) => !picked.includes(x)).map((x) => <button key={x} type="button" onClick={() => change({ order: [...picked, x] })} className={cn(TILE, 'min-h-12 py-2')}><Rich text={x} /></button>)}</div></>}
      </div>
    );
  }
  if (task.kind === 'sort')
    return <ul className="space-y-3">{task.items.map((x, i) => <li key={x.text} className={cn('flex flex-wrap items-center gap-3 rounded-2xl border-2 bg-card p-2.5 ps-4', locked && (value.bins?.[i] === x.bin ? 'border-good' : 'border-warn'))}><span className="min-w-32 flex-1 text-[17px] font-medium"><Rich text={x.text} /></span><span className="flex gap-2 max-sm:w-full" role="radiogroup" aria-label={x.text}>{([0, 1] as const).map((b) => <button key={b} type="button" role="radio" aria-checked={value.bins?.[i] === b} disabled={locked} onClick={() => change({ bins: task.items.map((_, k) => (k === i ? b : value.bins?.[k])) })} className={cn('min-h-11 rounded-xl border-2 px-4 py-1.5 text-[15px] font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring max-sm:flex-1', value.bins?.[i] === b ? 'border-brand bg-brand-soft text-brand' : 'enabled:hover:bg-accent')}>{task.bins[b]}</button>)}</span></li>)}</ul>;
  if (task.kind === 'do')
    return <div className="space-y-3"><p className="text-muted-foreground">{t('This one is away from the screen. Your ticks are kept, so you can close this and come back.')}</p><ul className="space-y-2.5">{task.steps.map((s, i) => <li key={s}><label className={cn(TILE, 'cursor-pointer', value.ticks?.[i] && GOOD)}><Checkbox checked={!!value.ticks?.[i]} disabled={locked} onCheckedChange={(v) => change({ ticks: task.steps.map((_, k) => (k === i ? v === true : !!value.ticks?.[k])) })} className="size-6 rounded-lg" /><span><Rich text={s} /></span></label></li>)}</ul></div>;
  if (self) return <Self looksFor={task.looksFor} own={value.own ?? []} change={(own) => change({ own })} locked={locked} />;
  if (task.kind === 'write')
    return <div className="space-y-3"><div className="relative"><Textarea rows={6} value={value.text ?? ''} disabled={locked} maxLength={6000} onChange={(e) => change({ text: e.target.value })} aria-label={t('Your answer')} className="min-h-40 rounded-2xl border-2 p-4 pe-14 text-[17px] leading-relaxed md:text-[17px]" /><span className="absolute end-2 top-2"><MicButton onText={(v) => change({ text: value.text ? `${value.text} ${v}` : v })} /></span></div><p className="text-sm text-muted-foreground tabular-nums">{t('{n} words. About {of} is good.', { n: count(value.text ?? ''), of: task.words })}</p><Looks items={task.looksFor} /></div>;
  return <Upload task={task} files={value.files ?? []} text={value.text ?? ''} change={change} locked={locked} />;
}
function Looks({ items }: { items: string[] }) {
  const t = useT();
  return <div className="rounded-2xl bg-muted p-4"><p className="mb-1.5 text-sm font-bold">{t('This is what is checked')}</p><Lines items={items} mark="•" /></div>;
}
function Match({ pairs, right, done, onDone, onMiss, locked }: { pairs: { a: string; b: string }[]; right: number[]; done: number[]; onDone: (d: number[]) => void; onMiss: () => void; locked: boolean }) {
  const [side, setSide] = useState<{ a?: number; b?: number }>({});
  const [bad, setBad] = useState<{ a: number; b: number } | null>(null);
  const pick = (s: 'a' | 'b', i: number) => {
    const now = { ...side, [s]: side[s] === i ? undefined : i };
    if (now.a === undefined || now.b === undefined) return setSide(now);
    setSide({});
    // The same meaning may stand on two cards. Then both are right.
    if (now.a === now.b || pairs[now.a].b === pairs[now.b].b) return onDone([...done, now.a]);
    onMiss();
    setBad({ a: now.a, b: now.b });
    setTimeout(() => setBad(null), 700);
  };
  const tile = (s: 'a' | 'b', i: number) => <button key={i} type="button" disabled={locked || done.includes(i) || !!bad} aria-pressed={side[s] === i} onClick={() => pick(s, i)} className={cn(TILE, 'w-full', side[s] === i && ON, done.includes(i) && 'border-good bg-good-soft opacity-60 shadow-none', bad?.[s] === i && `${BAD} animate-[shake_0.4s]`)}><Rich text={pairs[i][s]} /></button>;
  return <div className="grid grid-cols-2 gap-3 sm:gap-5"><div className="grid auto-rows-fr gap-3">{pairs.map((_, i) => tile('a', i))}</div><div className="grid auto-rows-fr gap-3">{right.map((i) => tile('b', i))}</div></div>;
}
function Self({ looksFor, own, change, locked }: { looksFor: string[]; own: boolean[]; change: (own: boolean[]) => void; locked: boolean }) {
  const t = useT();
  return <div className="space-y-3"><p className="text-muted-foreground">{t('Look at your work again and tick only what is really true.')}</p><ul className="space-y-2.5">{looksFor.map((s, i) => <li key={s}><label className={cn(TILE, 'cursor-pointer', own[i] && GOOD)}><Checkbox checked={!!own[i]} disabled={locked} onCheckedChange={(v) => change(looksFor.map((_, k) => (k === i ? v === true : !!own[k])))} className="size-6 rounded-lg" /><span>{s}</span></label></li>)}</ul></div>;
}
function Upload({ task, files, text, change, locked }: { task: Extract<QuestTask, { kind: 'upload' }>; files: Files; text: string; change: (v: Value) => void; locked: boolean }) {
  const t = useT();
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const add = async (list: FileList | null) => {
    const next = [...files];
    for (const file of [...(list ?? [])]) {
      if (next.length >= 3) { toast(t('Three files are enough.')); break; }
      try {
        if (file.type.startsWith('image/')) { const { mime, data } = splitDataUrl(await shrinkImage(file, 1100)); next.push({ name: file.name, mime, data }); }
        else if (/\.(txt|md|csv)$/i.test(file.name) || file.type.startsWith('text/')) next.push({ name: file.name, mime: 'text/plain', data: (await file.text()).slice(0, 12_000) });
        else if (file.type === 'application/pdf') {
          if (file.size > 4_000_000) throw new Error('This file is too large. 4 MB is the most.');
          const r = await fetch('/api/parse-document', { method: 'POST', headers: { 'content-type': 'application/pdf' }, body: file }).catch(() => null);
          const read = r?.ok ? ((await r.json()) as { text?: string }).text : undefined;
          if (!read) throw new Error('That PDF could not be read. Take a photo of the page instead.');
          next.push({ name: file.name, mime: 'text/plain', data: read.slice(0, 12_000) });
        } else throw new Error('Use a photo, a PDF or a text file.');
      } catch (error) { toast.error(t(error instanceof Error ? error.message : 'That file could not be read.')); }
    }
    change({ files: next });
  };
  return (
    <div className="space-y-4">
      {files.length > 0 && <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">{files.map((f, i) => <li key={`${f.name}${i}`} className="relative overflow-hidden rounded-2xl border-2 bg-card">{f.mime.startsWith('image/') ? <img src={`data:${f.mime};base64,${f.data}`} alt={t('Your photo {n}', { n: i + 1 })} className="aspect-square w-full object-cover" /> : <p className="line-clamp-6 aspect-square p-3 text-xs text-muted-foreground"><strong className="block truncate text-sm text-foreground">{f.name}</strong>{f.data}</p>}{!locked && <Button size="icon-sm" variant="secondary" className="absolute end-1.5 top-1.5 rounded-full" onClick={() => change({ files: files.filter((_, k) => k !== i) })} aria-label={t('Remove {name}', { name: f.name })}><Trash2Icon /></Button>}</li>)}</ul>}
      {!locked && files.length < 3 && (
        <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); }} className={cn('flex w-full flex-col items-center gap-2 rounded-3xl border-3 border-dashed px-5 text-center outline-none hover:border-brand hover:bg-brand-soft focus-visible:ring-3 focus-visible:ring-ring', files.length ? 'py-5' : 'py-10', over && 'border-brand bg-brand-soft')}>
          <span className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand">{task.accept === 'photo' ? <CameraIcon className="size-7" /> : <FileUpIcon className="size-7" />}</span>
          <span className="text-lg font-bold">{files.length ? t('Add one more') : task.accept === 'photo' ? t('Add a photo of your work') : t('Add your file or a photo')}</span>
          <span className="text-sm text-muted-foreground">{t('Take it with your phone, or drop a file here.')}</span>
        </button>
      )}
      <input ref={input} type="file" multiple hidden accept="image/*,.pdf,.txt,.md,.csv" onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
      {files.length > 0 && <Textarea rows={2} value={text} disabled={locked} maxLength={1500} onChange={(e) => change({ text: e.target.value })} placeholder={t('Say something about it, if you like')} aria-label={t('Say something about it, if you like')} className="rounded-2xl border-2 p-3" />}
      <Looks items={task.looksFor} />
    </div>
  );
}
const PAPER = ['#93a8ff', '#ff9478', '#ffc83d', '#58dcb5', '#76cdff'];
export function Confetti() {
  return <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden lite:hidden">{Array.from({ length: 44 }, (_, i) => <span key={i} className="absolute top-0 block h-3.5 w-2 rounded-[2px] opacity-0" style={{ left: `${(i * 37) % 100}%`, background: PAPER[i % 5], animation: `confetti ${2.2 + ((i * 13) % 10) / 6}s ${((i * 7) % 10) / 14}s cubic-bezier(0.2, 0.6, 0.5, 1) forwards`, ['--dx' as string]: `${((i * 29) % 90) - 45}px` }} />)}</div>;
}
function Finish({ level, stars, xp, onNext, onPath, back }: { back?: string; level: QuestLevel; stars: 1 | 2 | 3; xp: number; onNext: () => void; onPath: () => void }) {
  const t = useT();
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-background px-4">
      <Confetti />
      <div className="flex w-full max-w-md flex-col items-center gap-6 text-center">
        <div className="flex items-end gap-2" role="img" aria-label={t('{n} of 3 stars', { n: stars })}>{[1, 2, 3].map((n) => <StarIcon key={n} style={{ animationDelay: `${n * 0.18}s` }} className={cn('animate-[pop_0.5s_both]', n === 2 ? 'size-24' : 'mb-1 size-18', n <= stars ? 'fill-[#ffc83d] text-[#e5a50a]' : 'fill-muted text-border')} />)}</div>
        <div className="space-y-1"><h1 className="text-3xl font-extrabold tracking-tight">{t('Level finished')}</h1><p className="text-lg text-muted-foreground">{level.title}</p></div>
        <p className="rounded-2xl border-2 border-[#ffc83d] px-6 py-2.5 text-xl font-extrabold tabular-nums">+{xp} XP</p>
        <div className="flex w-full flex-col gap-3"><Big good className="w-full" onClick={onNext}>{t('Go on')}</Big><Button variant="ghost" size="lg" onClick={onPath}>{t(back ?? 'Back to the path')}</Button></div>
      </div>
    </div>
  );
}
