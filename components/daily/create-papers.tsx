'use client';
/** Makes one or more model papers: from a subject, from a lesson, or from what this student gets wrong. */
import { useMemo, useState } from 'react';
import { BookOpenIcon, CheckIcon, FileCheckIcon, LayersIcon, MinusIcon, PlusIcon, ShapesIcon, TargetIcon } from 'lucide-react';
import { cn } from 'cn';
import type { ExistingPaper, PaperFormat, PaperSize, PaperSource, PaperWish, Standard } from '@/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useHasAi } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { blueprint, FORMATS, levelName, maxOf, paperName, SIZES } from '@/lib/papers/format';
import { unitsOf } from '@/lib/quests/days';
import { starters, weakPoints } from '@/lib/quests/source';
import { guessKind, KINDS, kindOf } from '@/lib/quests/subjects';
import { useDaily } from '@/stores/daily';
import { useLearning } from '@/stores/learning';
import { useLibrary } from '@/stores/library';
import { usePapers } from '@/stores/papers';
import { LevelFields, type Level } from './choose-subjects';
import { ExistingPapers } from './existing-papers';
import { SubjectIcon } from './subject-icon';

export interface PaperStart { from?: PaperSource['type']; id?: string; keys?: string[]; standard?: Standard; grade?: number }
interface Props { open: boolean; start?: PaperStart; onClose: () => void; onMade: (ids: string[]) => void }
const CHOICE = 'group/choice h-auto min-h-14 w-full justify-start gap-3 rounded-xl px-3 py-2 text-start font-normal whitespace-normal data-[state=on]:border-brand data-[state=on]:bg-brand-soft';
export const KIND_NAME = { mcq: ['multiple-choice question', 'multiple-choice questions'], short: ['short question', 'short questions'], structured: ['structured question', 'structured questions'], essay: ['essay question', 'essay questions'] } as const;

export function CreatePapers({ open, start, onClose, onMade }: Props) {
  return <Dialog open={open} onOpenChange={(v) => !v && onClose()}><DialogContent className="flex max-h-[92dvh] flex-col gap-5 sm:max-w-2xl">{open && <Form start={start} onClose={onClose} onMade={onMade} />}</DialogContent></Dialog>;
}
function Block({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return <fieldset className="space-y-2.5"><legend className="mb-2 font-bold">{title}</legend>{note && <p className="-mt-1.5 text-sm text-muted-foreground">{note}</p>}{children}</fieldset>;
}
function Form({ start, onClose, onMade }: Omit<Props, 'open'>) {
  const t = useT();
  const hasAi = useHasAi();
  const { subjects, books } = useDaily();
  const papers = usePapers((s) => s.papers);
  const review = useLearning((s) => s.review);
  const all = useLibrary((s) => s.courses);
  const lessons = useMemo(() => all.filter((c) => c.scenes.length > 2), [all]);
  const weak = useMemo(() => weakPoints(review, papers, subjects), [review, papers, subjects]);
  /** A window for one lesson does not ask where the questions come from. */
  const fixed = start?.from === 'lesson' && !!start.id;
  const [from, setFrom] = useState<PaperSource['type']>(start?.from ?? (subjects.length ? 'subject' : weak.length ? 'weak' : 'lesson'));
  const [subjectId, setSubject] = useState(start?.from === 'subject' && start.id ? start.id : subjects[0]?.id ?? '');
  const [lessonId, setLesson] = useState(start?.from === 'lesson' ? start.id ?? '' : lessons[0]?.id ?? '');
  const [units, setUnits] = useState<number[]>([]);
  const [keys, setKeys] = useState<string[]>(start?.keys ?? weak.slice(0, 6).map((w) => w.key));
  const subject = subjects.find((s) => s.id === subjectId);
  const lesson = lessons.find((c) => c.id === lessonId);
  const first = subjects.find((s) => s.id === start?.id) ?? subjects[0];
  const [level, setLevel] = useState<Level>({ standard: start?.standard ?? first?.standard ?? 'ol', grade: start?.grade ?? first?.grade ?? 9, exam: first?.exam ?? '' });
  const guess = useMemo(() => (lesson ? (lesson.topic !== 'other' ? 'maths' : guessKind(`${lesson.title} ${lesson.prompt}`) ?? guessKind(lesson.scenes.map((s) => s.title).join(' ')) ?? 'other') : 'other'), [lesson]);
  const [kindOfLesson, setKindOfLesson] = useState<string | null>(null);
  const [format, setFormat] = useState<PaperFormat>('both');
  const [size, setSize] = useState<PaperSize>('short');
  const [count, setCount] = useState(1);
  const [focus, setFocus] = useState(true);
  const book = books.find((b) => b.subjectId === subjectId);
  const script = book?.script === 'si' || book?.script === 'ta' ? book.script : 'en';
  const [language, setLanguage] = useState<'en' | 'si' | 'ta' | null>(null);
  const [term, setTerm] = useState('');
  const [year, setYear] = useState('');
  const [existing, setExisting] = useState<ExistingPaper[]>([]);
  const yearNumber = year.trim() ? Number(year) : undefined;
  const validYear = yearNumber === undefined || Number.isInteger(yearNumber) && yearNumber >= 1000 && yearNumber <= 9999;

  const chosen = weak.filter((w) => keys.includes(w.key));
  const kind = from === 'subject' ? subject?.kind ?? 'other' : from === 'lesson' ? kindOfLesson ?? guess : chosen.length && chosen.every((w) => w.kind === chosen[0].kind) ? chosen[0].kind ?? 'other' : 'other';
  const name = from === 'subject' ? subject?.name ?? '' : kind === 'other' ? (from === 'weak' ? 'All my subjects' : lesson?.title ?? '') : kindOf(kind).name;
  const list = subject ? unitsOf(subject, books, starters(subject)) : [];
  const plan = blueprint({ standard: level.standard, kind, format, size });
  const minutes = plan.minutes[0] + plan.minutes[1];
  const linked = weak.some((w) => (from === 'subject' ? w.subjectId === subjectId || w.kind === subject?.kind : w.lessonId === lessonId || (lesson && w.maths === lesson.topic)));
  const ready = (from === 'subject' ? !!subject && list.length > 0 : from === 'lesson' ? !!lesson : chosen.length > 0) && validYear;
  const make = async () => {
    const wish: PaperWish = {
      from: { type: from, ...(from === 'subject' ? { id: subjectId, units } : from === 'lesson' ? { id: lessonId } : { keys: chosen.map((w) => w.key) }) },
      focus: from === 'weak' || (focus && linked), subject: name, kind, standard: level.standard, grade: level.grade, ...(level.standard === 'other' && level.exam.trim() ? { exam: level.exam.trim() } : {}),
      ...(term.trim() ? { term: term.trim() } : {}), ...(yearNumber !== undefined ? { year: yearNumber } : {}),
      format, size, language: hasAi ? language ?? script : from === 'subject' ? script : 'en',
    };
    onMade(await usePapers.getState().create(wish, from === 'weak' ? 'Your weak points' : from === 'lesson' ? lesson!.title : name, count, existing));
  };
  const toggle = <T,>(l: T[], x: T) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  return (
    <>
      <DialogHeader><DialogTitle>{t('Make model papers')}</DialogTitle><DialogDescription>{fixed && lesson ? <>{t('About your lesson')} “<span className="bidi">{lesson.title}</span>”</> : t('New questions every time, in the form of the real exam.')}</DialogDescription></DialogHeader>
      <div className="-mx-1 min-h-0 flex-1 space-y-7 overflow-y-auto scroll-thin px-1 pb-1">
        {!fixed && (
          <Block title={t('What is it about?')}>
            <ToggleGroup type="single" variant="outline" spacing={2} value={from} onValueChange={(v) => { if (v) { setFrom(v as PaperSource['type']); setExisting([]); } }} aria-label={t('What is it about?')} className="grid w-full grid-cols-3 gap-2">
              {([['subject', 'A subject', ShapesIcon], ['lesson', 'A lesson', BookOpenIcon], ['weak', 'My weak points', TargetIcon]] as const).map(([v, label, Icon]) => <ToggleGroupItem key={v} value={v} className={cn(CHOICE, 'justify-center max-sm:flex-col max-sm:gap-1 max-sm:px-1.5 max-sm:text-center')}><Icon className="size-5 text-brand" /><span className="font-semibold">{t(label)}</span></ToggleGroupItem>)}
            </ToggleGroup>
            {from === 'subject' && (subjects.length ? <div className="space-y-3">
              <div className="flex flex-wrap gap-2">{subjects.map((s) => <button key={s.id} type="button" aria-pressed={s.id === subjectId} onClick={() => { setSubject(s.id); setUnits([]); setExisting([]); setLevel({ standard: s.standard, grade: s.grade, exam: s.exam ?? '' }); }} className={cn('flex min-h-11 items-center gap-2 rounded-xl border-2 p-1.5 pe-3 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring', s.id === subjectId ? 'border-brand bg-brand-soft' : 'hover:bg-accent')}><SubjectIcon kind={s.kind} className="size-8 rounded-lg" />{t(s.name)}</button>)}</div>
              {list.length > 1 && <div className="max-h-52 overflow-y-auto scroll-thin rounded-xl border p-1.5"><label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 font-semibold hover:bg-accent"><Checkbox checked={!units.length} onCheckedChange={() => setUnits([])} /> {book ? t('All chapters') : t('All topics')}</label>{list.map((u, i) => <label key={i} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-accent"><Checkbox checked={units.includes(i)} onCheckedChange={() => setUnits((l) => toggle(l, i))} /> <span className="bidi min-w-0 truncate">{u.title}</span></label>)}</div>}
              {!book && <p className="text-sm text-muted-foreground">{t('With your school book the questions come from your own chapters. You can add it under Today.')}</p>}
            </div> : <p className="rounded-xl border border-dashed p-4 text-muted-foreground">{t('Choose your subjects under Today first.')}</p>)}
            {from === 'lesson' && (lessons.length ? <Select value={lessonId} onValueChange={(v) => { setLesson(v); setKindOfLesson(null); setExisting([]); }}><SelectTrigger className="h-11 w-full" aria-label={t('Which lesson?')}><SelectValue /></SelectTrigger><SelectContent>{lessons.map((c) => <SelectItem key={c.id} value={c.id}><span className="bidi">{c.title}</span></SelectItem>)}</SelectContent></Select> : <p className="rounded-xl border border-dashed p-4 text-muted-foreground">{t('You have no lessons yet.')}</p>)}
            {from === 'weak' && (weak.length ? <div className="max-h-60 space-y-0.5 overflow-y-auto scroll-thin rounded-xl border p-1.5">{weak.map((w) => <label key={w.key} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-accent"><Checkbox checked={keys.includes(w.key)} onCheckedChange={() => setKeys((l) => toggle(l, w.key))} /> <span className="bidi min-w-0 flex-1 truncate font-medium">{t(w.title)}</span><span className="shrink-0 text-sm text-muted-foreground">{w.wrong ? t(w.wrong === 1 ? '1 wrong' : '{n} wrong', { n: w.wrong }) : `${w.percent}%`}</span></label>)}</div> : <p className="rounded-xl border border-dashed p-4 text-muted-foreground">{t('Nothing here yet. Do some levels, a quiz or a paper, and the app sees what is hard for you.')}</p>)}
          </Block>
        )}
        {from === 'lesson' && lesson && <div className="flex flex-wrap items-center gap-3"><Label htmlFor="paper-subject">{t('Subject')}</Label><Select value={kindOfLesson ?? guess} onValueChange={setKindOfLesson}><SelectTrigger id="paper-subject" className="w-60"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(KINDS).map(([id, k]) => <SelectItem key={id} value={id}>{t(k.name)}</SelectItem>)}</SelectContent></Select></div>}
        {from !== 'weak' && linked && <label className="flex cursor-pointer items-center gap-4 rounded-2xl bg-brand-soft p-4"><TargetIcon className="size-6 shrink-0 text-brand" aria-hidden /><span className="flex-1"><span className="block font-bold">{t('More about my weak points')}</span><span className="block text-sm text-muted-foreground">{t('More questions are about what you got wrong before.')}</span></span><Switch checked={focus} onCheckedChange={setFocus} /></label>}
        <Block title={t('Which questions?')}>
          <ToggleGroup type="single" variant="outline" spacing={2} value={format} onValueChange={(v) => v && setFormat(v as PaperFormat)} aria-label={t('Which questions?')} className="grid w-full grid-cols-3 gap-2">
            {(Object.keys(FORMATS) as PaperFormat[]).map((k) => <ToggleGroupItem key={k} value={k} className={CHOICE}><span><span className="block font-bold">{t(FORMATS[k].name)}</span><span className="block text-sm text-muted-foreground max-sm:hidden">{t(FORMATS[k].note)}</span></span></ToggleGroupItem>)}
          </ToggleGroup>
        </Block>
        <Block title={t('Which exam?')}><LevelFields value={level} onChange={(value) => { setLevel(value); setExisting([]); }} /></Block>
        <Block title={t('Term metadata (optional)')} note={t('Leave term and year blank when they are not known. No term name or year is inferred.')}>
          <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="paper-term">{t('Term')}</Label><Input id="paper-term" maxLength={80} value={term} onChange={(event) => setTerm(event.target.value)} placeholder={t('Leave blank if unknown')} /></div><div className="space-y-1.5"><Label htmlFor="paper-year">{t('Year')}</Label><Input id="paper-year" type="number" inputMode="numeric" min={1000} max={9999} value={year} onChange={(event) => setYear(event.target.value)} placeholder={t('Leave blank if unknown')} /></div></div>
          {!validYear && <p className="text-sm text-warn-text">{t('Enter a four-digit year, or leave it blank.')}</p>}
        </Block>
        <div className="grid gap-7 sm:grid-cols-2">
          <Block title={t('How long?')}><ToggleGroup type="single" variant="outline" spacing={2} value={size} onValueChange={(v) => v && setSize(v as PaperSize)} aria-label={t('How long?')} className="grid w-full grid-cols-3 gap-2">{(Object.keys(SIZES) as PaperSize[]).map((k) => <ToggleGroupItem key={k} value={k} className={cn(CHOICE, 'min-h-11 justify-center px-1 text-center font-semibold')}>{t(SIZES[k].name)}</ToggleGroupItem>)}</ToggleGroup></Block>
          <Block title={t('How many papers?')}><div className="flex h-11 w-fit items-center gap-1 rounded-xl border p-1"><Button variant="ghost" size="icon" disabled={count < 2} onClick={() => setCount(count - 1)} aria-label={t('One less')}><MinusIcon /></Button><output className="w-10 text-center text-xl font-bold tabular-nums">{count}</output><Button variant="ghost" size="icon" disabled={count > 4} onClick={() => setCount(count + 1)} aria-label={t('One more')}><PlusIcon /></Button></div></Block>
        </div>
        {hasAi && <Block title={t('Language of the paper')}><ToggleGroup type="single" variant="outline" spacing={2} value={language ?? script} onValueChange={(v) => v && setLanguage(v as 'en')} aria-label={t('Language of the paper')} className="flex flex-wrap gap-2">{([['en', 'English'], ['si', 'සිංහල'], ['ta', 'தமிழ்']] as const).map(([v, label]) => <ToggleGroupItem key={v} value={v} className="h-11 rounded-xl px-5 font-semibold data-[state=on]:border-brand data-[state=on]:bg-brand-soft">{label}</ToggleGroupItem>)}</ToggleGroup></Block>}
        <ExistingPapers standard={level.standard} grade={level.grade} subject={kind} subjectName={name} term={term} year={year} value={existing} onChange={setExisting} />
        <section aria-live="polite" className="space-y-2 rounded-2xl bg-muted p-4">
          <h3 className="flex items-center gap-2 font-bold"><LayersIcon className="size-5 text-brand" aria-hidden /> {t('Each paper')}: {levelName(level, t)}, {minutes < 60 ? t('{n} minutes', { n: minutes }) : t('{h} h {m} min', { h: Math.floor(minutes / 60), m: minutes % 60 })}</h3>
          <ul className="space-y-1 text-[15px]">{plan.parts.map((p) => <li key={p.id} className="flex flex-wrap items-baseline gap-x-2"><CheckIcon className="size-4 self-center text-good-text" strokeWidth={3} aria-hidden /><span className="font-semibold">{paperName(p, t)}</span><span>{p.count} {t(KIND_NAME[p.kind][p.count === 1 ? 0 : 1])}{p.answer < p.count ? `, ${t('answer {n}', { n: p.answer })}` : ''}</span><span className="text-muted-foreground">{t('{n} marks', { n: maxOf(p) })}</span></li>)}</ul>
          {plan.notes.map((n) => <p key={n} className="text-sm text-muted-foreground">{t(n)}</p>)}
          {!hasAi && <p className="text-sm text-muted-foreground">{level.standard === 'al' ? t('Without an AI key the questions come from the text itself, so they are easier than in the real A/L exam. Add a key in Settings for real exam questions.') : t('Without an AI key the questions come from the text itself. With a key they are closer to the real exam.')}</p>}
        </section>
      </div>
      <DialogFooter><Button variant="outline" onClick={onClose}>{t('Cancel')}</Button><Button onClick={() => void make()} disabled={!ready}><FileCheckIcon /> {count === 1 ? t('Make the paper') : t('Make {n} papers', { n: count })}</Button></DialogFooter>
    </>
  );
}
