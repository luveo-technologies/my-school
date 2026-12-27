'use client';
/** One model paper: the front page, the exam, and the marked paper. */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeftIcon, ClockIcon, FileCheckIcon, PlayIcon, PrinterIcon, RotateCcwIcon } from 'lucide-react';
import type { Paper } from '@/types';
import { SubjectIcon } from '@/components/daily/subject-icon';
import { KIND_NAME } from '@/components/daily/create-papers';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/lib/i18n';
import { gradeOf, levelName, maxOf } from '@/lib/papers/format';
import { useDaily } from '@/stores/daily';
import { usePapers } from '@/stores/papers';
import { ExistingPaperList } from './existing-papers';
import { PrintPaper } from './print-paper';
import { Result } from './result';
import { Sitting } from './sitting';

export const PAPERS = '/daily?tab=papers';
export function PaperRoute() {
  const t = useT();
  const id = decodeURIComponent(usePathname().split('/')[2] ?? '');
  const { ready, making } = usePapers();
  const paper = usePapers((s) => s.papers.find((p) => p.id === id));
  useEffect(() => { void usePapers.getState().load(); void useDaily.getState().load(); }, []);
  if (!ready) return <div className="grid h-dvh place-items-center"><Spinner className="size-6" /></div>;
  if (!paper) return <Empty className="h-dvh"><EmptyHeader><EmptyTitle>{t('This paper is not here')}</EmptyTitle><EmptyDescription>{t('It was deleted, or it was made in another browser.')}</EmptyDescription></EmptyHeader><EmptyContent><Button asChild><Link href={PAPERS}>{t('Your papers')}</Link></Button></EmptyContent></Empty>;
  if (paper.status !== 'ready') return <Empty className="h-dvh"><EmptyHeader><EmptyTitle>{making[id] ? t('Writing the questions') : t('This paper was not finished.')}</EmptyTitle><EmptyDescription>{paper.status === 'failed' && paper.note ? t(paper.note) : t('A long paper takes a few minutes.')}</EmptyDescription></EmptyHeader><EmptyContent>{making[id] ? <Spinner className="size-6 text-brand" /> : <Button onClick={() => void usePapers.getState().retry(id)}><RotateCcwIcon /> {t('Try again')}</Button>}<Button asChild variant="ghost"><Link href={PAPERS}>{t('Your papers')}</Link></Button></EmptyContent></Empty>;
  return <Open key={paper.id} paper={paper} />;
}
function Open({ paper }: { paper: Paper }) {
  /** What goes to the printer: the questions, or the questions with the answers. */
  const [sheet, setSheet] = useState<'questions' | 'answers' | null>(null);
  useEffect(() => {
    if (!sheet) return;
    const done = () => setSheet(null);
    window.addEventListener('afterprint', done);
    // The pictures of the formulas need a moment to appear.
    const timer = setTimeout(() => window.print(), 350);
    return () => { clearTimeout(timer); window.removeEventListener('afterprint', done); };
  }, [sheet]);
  const s = paper.sitting;
  return (
    <>
      <div className="print:hidden">{!s ? <Front paper={paper} onPrint={setSheet} /> : s.endedAt ? <Result paper={paper} onPrint={setSheet} /> : <Sitting paper={paper} />}</div>
      {sheet && <PrintPaper paper={paper} answers={sheet === 'answers'} />}
    </>
  );
}
export const timeText = (minutes: number, t: ReturnType<typeof useT>) => (minutes < 60 ? t('{n} minutes', { n: minutes }) : minutes % 60 ? t('{h} h {m} min', { h: Math.floor(minutes / 60), m: minutes % 60 }) : t(minutes === 60 ? '1 hour' : '{n} hours', { n: minutes / 60 }));
export function PrintMenu({ onPrint, size = 'lg' }: { onPrint: (v: 'questions' | 'answers') => void; size?: 'lg' | 'default' }) {
  const t = useT();
  return <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size={size}><PrinterIcon /> {t('Print')}</Button></DropdownMenuTrigger><DropdownMenuContent align="start"><DropdownMenuItem onSelect={() => onPrint('questions')}>{t('Questions only')}</DropdownMenuItem><DropdownMenuItem onSelect={() => onPrint('answers')}>{t('Questions with the answers')}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>;
}
export function PaperTitle({ paper }: { paper: Paper }) {
  const t = useT();
  return <><span className="bidi">{t(paper.title)}</span>: {t('paper {n}', { n: paper.n })}</>;
}
function Front({ paper, onPrint }: { paper: Paper; onPrint: (v: 'questions' | 'answers') => void }) {
  const t = useT();
  const { wish } = paper;
  const start = (clock: boolean) => { usePapers.getState().start(paper.id, clock); window.scrollTo(0, 0); };
  const total = paper.minutes[0] + paper.minutes[1];
  const term = [wish.term, wish.year ? String(wish.year) : ''].filter(Boolean).join(' ');
  return (
    <main className="mx-auto w-full max-w-3xl px-3 pt-3 pb-16 sm:px-6">
      <Button asChild variant="ghost" className="-ms-2 mb-3"><Link href={PAPERS}><ArrowLeftIcon className="rtl:rotate-180" /> {t('Your papers')}</Link></Button>
      <article className="space-y-7 rounded-3xl border bg-card p-6 sm:p-9">
        <header className="flex items-start gap-4 border-b pb-6">
          <SubjectIcon kind={wish.from.type === 'weak' ? 'weak' : wish.kind} className="size-14" />
          <div><p className="font-semibold text-muted-foreground">{levelName(wish, t)}{term ? ` · ${term}` : ''} · {t('Model paper')}</p><h1 className="text-2xl leading-tight font-bold tracking-tight sm:text-3xl"><PaperTitle paper={paper} /></h1></div>
        </header>
        {([1, 2] as const).map((n) => { const parts = paper.parts.filter((p) => p.paper === n); return parts.length > 0 && (
          <section key={n} className="space-y-3">
            <h2 className="flex items-baseline justify-between gap-3 text-lg font-bold">{n === 1 ? t('Paper I') : t('Paper II')}<span className="text-base font-medium text-muted-foreground">{timeText(paper.minutes[n - 1], t)}</span></h2>
            <ul className="space-y-2">{parts.map((p) => <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-4 rounded-2xl bg-muted px-4 py-3"><span><span className="font-semibold">{(p.name && t(p.name)) || t('Paper {n}', { n: n === 1 ? 'I' : 'II' })}</span>: {p.count} {t(KIND_NAME[p.kind][p.count === 1 ? 0 : 1])}. {p.answer === p.count ? t('Answer all.') : t('Answer {n} of them.', { n: p.answer })}</span><span className="text-muted-foreground tabular-nums">{t('{n} marks', { n: maxOf(p) })}</span></li>)}</ul>
          </section>
        ); })}
        {paper.note && <div className="space-y-1 text-[15px] text-muted-foreground">{paper.note.split('\n').map((l) => <p key={l}>{t(l)}</p>)}</div>}
        <ExistingPaperList papers={paper.existingPapers ?? []} />
        <div className="flex flex-wrap gap-3 border-t pt-6">
          <Button size="lg" onClick={() => start(true)}><ClockIcon /> {t('Start with the clock, {time}', { time: timeText(total, t) })}</Button>
          <Button size="lg" variant="outline" onClick={() => start(false)}><PlayIcon /> {t('Start without a clock')}</Button>
          <PrintMenu onPrint={onPrint} />
        </div>
        {paper.past.length > 0 && <section className="space-y-2"><h2 className="font-bold">{t('Earlier tries')}</h2><ul className="flex flex-wrap gap-2">{paper.past.map((p) => <li key={p.at} className="flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm"><FileCheckIcon className="size-4 text-brand" aria-hidden /> <span className="font-bold tabular-nums">{p.percent}%</span> {t('Grade {g}', { g: gradeOf(p.percent, wish.standard) })} · {new Date(p.at).toLocaleDateString()}</li>)}</ul></section>}
      </article>
    </main>
  );
}
