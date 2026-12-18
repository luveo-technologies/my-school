'use client';
/** The exam itself. One part of the paper is open at a time, and everything is saved while the student works. */
import Link from 'next/link';
import { memo, useEffect, useRef, useState } from 'react';
import { CameraIcon, ClockIcon, EyeIcon, EyeOffIcon, SendIcon, XIcon } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from 'cn';
import type { Paper, PaperPart, PaperQuestion, PaperSitting } from '@/types';
import { MathInput } from '@/components/maths/math-input';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { shrinkImage, splitDataUrl } from '@/lib/files';
import { useT } from '@/lib/i18n';
import { paperName } from '@/lib/papers/format';
import { tried, usePapers } from '@/stores/papers';
import { numbered, Words } from './question';
import { PAPERS, PaperTitle } from './paper-page';

const two = (n: number) => String(n).padStart(2, '0');
export const clockText = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`);

/** Counts only while the page is open, so a student can stop and go on tomorrow. */
function useClock(paper: Paper) {
  const [used, setUsed] = useState(paper.sitting!.used);
  const now = useRef(used);
  useEffect(() => {
    const save = () => usePapers.getState().sit(paper.id, () => ({ used: now.current }));
    const timer = setInterval(() => { if (document.visibilityState === 'hidden') return; now.current += 1; setUsed(now.current); if (now.current % 10 === 0) save(); }, 1000);
    document.addEventListener('visibilitychange', save);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', save); if (!usePapers.getState().papers.find((p) => p.id === paper.id)?.sitting?.endedAt) save(); };
  }, [paper.id]);
  return used;
}
export function Sitting({ paper }: { paper: Paper }) {
  const t = useT();
  const s = paper.sitting!;
  const used = useClock(paper);
  const [at, setAt] = useState(0);
  const [ask, setAsk] = useState(false);
  const [seen, setSeen] = useState(true);
  const total = (paper.minutes[0] + paper.minutes[1]) * 60;
  const left = total - used;
  const over = s.clock && left <= 0;
  useEffect(() => { if (over && used - total < 2) toast.warning(t('Time is up. Finish your sentence and hand in your paper.'), { duration: 12_000 }); }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = numbered(paper);
  const part = paper.parts[at];
  const mine = all.filter((x) => x.part === part);
  // In a part with a choice, the questions a student leaves out on purpose are not missing.
  const missing = paper.parts.reduce((n, p) => n + Math.max(0, p.answer - p.questions.filter((q) => tried(q, s)).length), 0);
  const go = (i: number) => { setAt(i); window.scrollTo({ top: 0 }); };
  const handIn = () => { setAsk(false); usePapers.getState().sit(paper.id, () => ({ used })); void usePapers.getState().handIn(paper.id); window.scrollTo(0, 0); };
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex min-h-16 max-w-4xl items-center gap-3 px-3 sm:px-6">
          <Button asChild variant="ghost" size="icon" className="rounded-full"><Link href={PAPERS} aria-label={t('Stop for now. Your answers are kept.')} title={t('Stop for now. Your answers are kept.')}><XIcon /></Link></Button>
          <p className="min-w-0 flex-1 truncate font-bold max-sm:sr-only"><PaperTitle paper={paper} /></p>
          {s.clock && <button type="button" onClick={() => setSeen(!seen)} aria-label={seen ? t('Hide the clock') : t('Show the clock')} className={cn('flex h-10 items-center gap-2 rounded-full border-2 px-3.5 font-bold tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring max-sm:me-auto', left < 300 && 'border-[#ff7a59] text-coral-text')}><ClockIcon className="size-4.5" aria-hidden />{seen ? <span>{over ? `+${clockText(-left)}` : clockText(left)}</span> : null}{seen ? <EyeOffIcon className="size-4 text-muted-foreground" aria-hidden /> : <EyeIcon className="size-4 text-muted-foreground" aria-hidden />}</button>}
          <Button className={cn(!s.clock && 'max-sm:ms-auto')} onClick={() => setAsk(true)}><SendIcon className="rtl:-scale-x-100" /> {t('Hand in')}</Button>
        </div>
        {paper.parts.length > 1 && <nav aria-label={t('Parts of the paper')} className="mx-auto flex max-w-4xl gap-2 overflow-x-auto scroll-none px-3 pb-3 sm:px-6">{paper.parts.map((p, i) => { const n = Math.min(p.answer, p.questions.filter((q) => tried(q, s)).length); return <button key={p.id} type="button" aria-current={i === at ? 'step' : undefined} onClick={() => go(i)} className={cn('min-h-10 shrink-0 rounded-full border-2 px-4 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring', i === at ? 'border-brand bg-brand-soft' : 'hover:bg-accent')}>{paperName(p, t)} <span className={cn('ms-1 tabular-nums', n >= p.answer ? 'text-good-text' : 'text-muted-foreground')}>{n}/{p.answer}</span></button>; })}</nav>}
      </header>
      <main className="mx-auto max-w-4xl space-y-6 px-3 py-6 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><h1 className="text-2xl font-bold tracking-tight">{paperName(part, t)}</h1><p className="text-muted-foreground">{part.answer === part.count ? t('Answer all the questions.') : t('Answer {a} of the {b} questions.', { a: part.answer, b: part.count })} {t(part.marks === 1 ? '1 mark each' : '{n} marks each', { n: part.marks })}</p></div>
        {mine.length > 6 && <ol className="flex flex-wrap gap-1.5" aria-label={t('Questions')}>{mine.map(({ q, no }) => <li key={q.id}><a href={`#${q.id}`} className={cn('grid size-9 place-items-center rounded-lg border text-sm font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring', tried(q, s) ? 'border-brand bg-primary text-primary-foreground' : 'hover:bg-accent')}>{no}</a></li>)}</ol>}
        <ol className="space-y-5">{mine.map(({ q, no }) => <Item key={q.id} paper={paper.id} part={part} q={q} no={no} pick={s.picks[q.id]} texts={q.kind === 'written' ? q.parts.map((p) => `${s.texts[p.id] ?? ''}\u0000${s.texts[`${p.id}=`] ?? ''}`).join('\u0001') : ''} photos={s.photos[q.id]} />)}</ol>
        <div className="flex justify-between gap-3 pt-2">{at > 0 ? <Button size="lg" variant="outline" onClick={() => go(at - 1)}>{paperName(paper.parts[at - 1], t)}</Button> : <span />}{at < paper.parts.length - 1 ? <Button size="lg" onClick={() => go(at + 1)}>{t('Go on to {part}', { part: paperName(paper.parts[at + 1], t) })}</Button> : <Button size="lg" onClick={() => setAsk(true)}><SendIcon className="rtl:-scale-x-100" /> {t('Hand in')}</Button>}</div>
      </main>
      <AlertDialog open={ask} onOpenChange={setAsk}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t('Hand in your paper?')}</AlertDialogTitle><AlertDialogDescription>{missing ? t(missing === 1 ? '1 question has no answer yet.' : '{n} questions have no answer yet.', { n: missing }) : t('Every question has an answer. After this you see your marks.')}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t('Keep working')}</AlertDialogCancel><AlertDialogAction onClick={handIn}>{t('Hand in')}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </div>
  );
}
type Photos = PaperSitting['photos'][string];
/** Only the question that changes is drawn again: a full paper has more than forty. */
const Item = memo(function Item({ paper, part, q, no, pick, texts, photos }: { paper: string; part: PaperPart; q: PaperQuestion; no: number; pick?: number; texts: string; photos?: Photos }) {
  const t = useT();
  const { sit } = usePapers.getState();
  const wrote = texts.split('\u0001').map((x) => x.split('\u0000'));
  const type = (key: string, value: string) => sit(paper, (s) => ({ texts: { ...s.texts, [key]: value.slice(0, 5900) } }));
  return (
    <li id={q.id} className="scroll-mt-36 rounded-3xl border bg-card p-4 sm:p-6">
      {q.kind === 'mcq' ? (
        <fieldset className="space-y-4">
          <legend className="flex gap-3 text-lg leading-relaxed"><span className="font-bold tabular-nums">{no}.</span><Words text={q.prompt} className="font-medium" /></legend>
          <div className="grid gap-2 sm:grid-cols-2">{q.options.map((o, i) => (
            <label key={i} className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border-2 px-3.5 py-2 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring', pick === i ? 'border-brand bg-brand-soft' : 'hover:bg-accent')}>
              <input type="radio" className="sr-only" name={q.id} checked={pick === i} onChange={() => sit(paper, (s) => ({ picks: { ...s.picks, [q.id]: i } }))} />
              <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-full border-2 text-sm font-bold tabular-nums', pick === i && 'border-brand bg-primary text-primary-foreground')}>{i + 1}</span><Words text={o} />
            </label>
          ))}</div>
          {pick !== undefined && <button type="button" onClick={() => sit(paper, (s) => { const picks = { ...s.picks }; delete picks[q.id]; return { picks }; })} className="rounded-sm text-sm text-muted-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{t('Clear my choice')}</button>}
        </fieldset>
      ) : (
        <div className="space-y-5">
          <div className="flex gap-3 text-lg leading-relaxed"><span className="font-bold tabular-nums">{no}.</span>{q.prompt ? <Words text={q.prompt} className="flex-1 font-medium" /> : null}{!q.prompt && q.parts.length === 1 && <div className="flex-1"><Words text={q.parts[0].ask} className="font-medium" /></div>}</div>
          {q.parts.map((p, i) => {
            const lines = p.marks > 12 ? 9 : p.marks > 5 ? 5 : p.marks > 2 ? 3 : 2;
            return (
              <div key={p.id} className="space-y-2.5">
                {(q.prompt || q.parts.length > 1) && <p className="flex gap-3 leading-relaxed"><span className="font-semibold">{p.label}</span><Words text={p.ask} className="flex-1" /></p>}
                {(!p.check || p.marks > 2) && <Textarea value={wrote[i]?.[0] ?? ''} onChange={(e) => type(p.id, e.target.value)} rows={lines} maxLength={5900} aria-label={`${t('Question {n}', { n: no })} ${p.label}: ${p.check ? t('Your working') : t('Your answer')}`} placeholder={p.check ? t('Your working, line by line') : t('Your answer')} className="bidi rounded-2xl p-3.5 text-base leading-relaxed md:text-base" />}
                {p.check && <div className="max-w-sm space-y-1"><MathInput value={wrote[i]?.[1] ?? ''} onChange={(v) => type(`${p.id}=`, v)} label={<><span className="sr-only">{t('Question {n}', { n: no })} {p.label} </span>{t('Final answer')}</>} keys={false} className="[&>label]:text-muted-foreground" /></div>}
                <p className="text-end text-sm font-semibold text-muted-foreground tabular-nums">[{t(p.marks === 1 ? '1 mark' : '{n} marks', { n: p.marks })}]</p>
              </div>
            );
          })}
          {part.kind !== 'short' && <PhotoAnswers photos={photos ?? []} onChange={(next) => sit(paper, (s) => ({ photos: { ...s.photos, [q.id]: next } }))} />}
        </div>
      )}
    </li>
  );
});
/** Long answers can be written on real paper, as in the exam hall. */
function PhotoAnswers({ photos, onChange }: { photos: Photos; onChange: (p: Photos) => void }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const add = async (list: FileList | null) => {
    const next = [...photos];
    for (const file of [...(list ?? [])].slice(0, 2 - photos.length)) try { next.push(splitDataUrl(await shrinkImage(file, 1100))); } catch (e) { toast.error(t(e instanceof Error ? e.message : 'That file could not be read.')); }
    onChange(next);
  };
  return (
    <div className="flex flex-wrap items-center gap-3 border-t pt-4">
      {photos.map((p, i) => <span key={i} className="relative"><img src={`data:${p.mime};base64,${p.data}`} alt={t('Your photo {n}', { n: i + 1 })} className="h-24 rounded-xl border object-cover" /><Button size="icon-sm" variant="secondary" className="absolute -end-2 -top-2 rounded-full border" onClick={() => onChange(photos.filter((_, k) => k !== i))} aria-label={t('Remove photo {n}', { n: i + 1 })}><XIcon /></Button></span>)}
      {photos.length < 2 && <><Button variant="outline" onClick={() => input.current?.click()}><CameraIcon /> {photos.length ? t('Add one more') : t('Written on paper? Add a photo')}</Button><input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ''; }} /></>}
    </div>
  );
}
