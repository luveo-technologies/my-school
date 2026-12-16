'use client';
/** The student's papers, and what the app has learned about them: topics and ways of thinking that need work. */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ArrowRightIcon, FilePlus2Icon, FileTextIcon, MoreHorizontalIcon, RotateCcwIcon, TargetIcon, Trash2Icon } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from 'cn';
import type { Paper } from '@/types';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/lib/i18n';
import { FORMATS, gradeOf, insight, levelName, resultOf, SKILLS, type Share } from '@/lib/papers/format';
import { weakPoints } from '@/lib/quests/source';
import { useDaily } from '@/stores/daily';
import { useLearning } from '@/stores/learning';
import { unmarked, usePapers } from '@/stores/papers';
import { CreatePapers, type PaperStart } from './create-papers';
import { SubjectIcon } from './subject-icon';

const toneOf = (percent: number) => (percent >= 65 ? 'bg-good' : percent >= 40 ? 'bg-[#ffc83d]' : 'bg-[#ff7a59]');
export function Bar({ name, percent, note }: { name: string; percent: number; note?: string }) {
  return <div className="space-y-1"><p className="flex items-baseline justify-between gap-3"><span className="bidi min-w-0 truncate font-medium">{name}</span><span className="shrink-0 text-sm text-muted-foreground tabular-nums">{note ?? `${percent}%`}</span></p><div className="h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden><div className={cn('h-full rounded-full', toneOf(percent))} style={{ width: `${Math.max(3, percent)}%` }} /></div></div>;
}
const percentOf = (s: Share) => Math.round((s.got / s.max) * 100);

function PaperRow({ paper }: { paper: Paper }) {
  const t = useT();
  const router = useRouter();
  const making = usePapers((s) => s.making[paper.id]);
  const s = paper.sitting;
  const stuck = paper.status === 'making' && !making;
  const failed = paper.status === 'failed' || stuck;
  const percent = s?.endedAt ? resultOf(paper, s.marks).percent : undefined;
  const open = unmarked(paper).length;
  const kinds = new Set(paper.parts.map((p) => p.kind));
  const remove = async () => { const undo = await usePapers.getState().remove(paper.id); toast(t('Paper deleted'), { action: { label: t('Undo'), onClick: () => void undo() } }); };
  const facts = [paper.wish.from.type === 'weak' || paper.title === paper.wish.subject ? '' : t(paper.wish.subject), levelName(paper.wish, t), t(kinds.size > 1 && kinds.has('mcq') ? 'MCQ and essay' : FORMATS[kinds.has('mcq') ? 'mcq' : 'essay'].name), paper.minutes[0] + paper.minutes[1] ? t('{n} minutes', { n: paper.minutes[0] + paper.minutes[1] }) : ''].filter(Boolean).join(' · ');
  return (
    <li className="relative flex items-center gap-4 rounded-3xl border bg-card p-4 transition-colors has-[a:hover]:border-brand/60">
      <SubjectIcon kind={paper.wish.from.type === 'weak' ? 'weak' : paper.wish.kind} />
      <div className="min-w-0 flex-1">
        {paper.status === 'ready' ? <Link href={`/paper/${paper.id}`} className="bidi line-clamp-1 font-bold outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:after:ring-3 focus-visible:after:ring-ring">{t(paper.title)}: {t('paper {n}', { n: paper.n })}</Link> : <p className="bidi line-clamp-1 font-bold">{t(paper.title)}: {t('paper {n}', { n: paper.n })}</p>}
        {making ? <div className="mt-1.5 flex items-center gap-3" role="status"><div className="h-2 max-w-60 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.max(6, (making.done / making.of) * 100)}%` }} /></div><span className="text-sm text-muted-foreground">{t('Writing the questions')}</span></div>
          : failed ? <p className="text-sm text-warn-text">{t(stuck ? 'This paper was not finished.' : paper.note ?? 'That did not work. Try again.')}</p>
          : <p className="line-clamp-1 text-sm text-muted-foreground">{facts}</p>}
      </div>
      {making && <Spinner className="size-5 text-brand" />}
      {failed && <Button size="sm" variant="outline" className="relative z-10" onClick={() => void usePapers.getState().retry(paper.id)}><RotateCcwIcon /> {t('Try again')}</Button>}
      {paper.status === 'ready' && (percent !== undefined ? <span className="text-end"><span className="block text-xl leading-tight font-extrabold tabular-nums">{percent}%</span><span className="block text-sm text-muted-foreground">{open ? t('{n} to mark', { n: open }) : t('Grade {g}', { g: gradeOf(percent, paper.wish.standard) })}</span></span> : <span className="shrink-0 rounded-full border-2 px-4 py-1.5 text-sm font-bold max-sm:hidden">{s ? t('Go on') : t('Start')}</span>)}
      <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" className="relative z-10 rounded-full" aria-label={t('More for {title}', { title: t(paper.title) })}><MoreHorizontalIcon /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{paper.status === 'ready' && <DropdownMenuItem onSelect={() => router.push(`/paper/${paper.id}`)}><FileTextIcon /> {t('Open')}</DropdownMenuItem>}<DropdownMenuItem variant="destructive" onSelect={() => void remove()}><Trash2Icon /> {t('Delete')}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
    </li>
  );
}
export function Papers() {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const { papers, ready } = usePapers();
  const subjects = useDaily((s) => s.subjects);
  const review = useLearning((s) => s.review);
  const asked = params.get('subject') ? { from: 'subject' as const, id: params.get('subject')! } : params.get('lesson') ? { from: 'lesson' as const, id: params.get('lesson')! } : undefined;
  const [start, setStart] = useState<PaperStart | null>(asked ?? null);
  const weak = useMemo(() => weakPoints(review, papers, subjects), [review, papers, subjects]);
  const skills = useMemo(() => {
    const sum = new Map<string, Share>();
    for (const p of papers.filter((x) => x.sitting?.endedAt).slice(0, 8)) for (const s of insight(p, p.sitting!).skills) { const row = sum.get(s.key) ?? { key: s.key, got: 0, max: 0 }; row.got += s.got; row.max += s.max; sum.set(s.key, row); }
    return (Object.keys(SKILLS) as (keyof typeof SKILLS)[]).flatMap((k) => { const s = sum.get(k); return s ? [{ k, percent: percentOf(s) }] : []; });
  }, [papers]);
  // The buttons under Today open this tab with a subject in the address.
  const key = params.toString();
  const [seen, setSeen] = useState(key);
  if (key !== seen) { setSeen(key); if (asked) setStart(asked); }
  const close = () => { setStart(null); if (asked) router.replace('/daily?tab=papers', { scroll: false }); };
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="flex flex-col gap-4 rounded-3xl border bg-card p-5 sm:p-6">
          <span className="grid size-13 place-items-center rounded-2xl bg-brand-soft text-brand"><FilePlus2Icon className="size-7" aria-hidden /></span>
          <div className="flex-1 space-y-1"><h2 className="text-xl font-bold tracking-tight">{t('Model papers')}</h2><p className="text-muted-foreground">{t('MCQ, essay or both. O/L, A/L, a school test or another exam. You get the marks and the answers.')}</p></div>
          <Button size="lg" className="w-fit" onClick={() => setStart({})}>{t('Make model papers')} <ArrowRightIcon className="rtl:rotate-180" /></Button>
        </section>
        <section className="flex flex-col gap-4 rounded-3xl border bg-card p-5 sm:p-6">
          <div className="flex items-center gap-3"><span className="grid size-13 place-items-center rounded-2xl bg-[#ffc83d] text-[#4a3200]"><TargetIcon className="size-7" aria-hidden /></span><h2 className="text-xl font-bold tracking-tight">{t('What you need to work on')}</h2></div>
          {weak.length ? <ul className="flex-1 space-y-3">{weak.slice(0, 4).map((w) => <li key={w.key}><Bar name={t(w.title)} percent={w.percent} note={w.wrong ? t(w.wrong === 1 ? '1 wrong' : '{n} wrong', { n: w.wrong }) : `${w.percent}%`} /></li>)}</ul> : <p className="flex-1 text-muted-foreground">{t('Nothing here yet. Do some levels, a quiz or a paper, and the app sees what is hard for you.')}</p>}
          <Button size="lg" variant={weak.length ? 'default' : 'outline'} className="w-fit" disabled={!weak.length} onClick={() => setStart({ from: 'weak' })}>{t('Make a paper just for me')} <ArrowRightIcon className="rtl:rotate-180" /></Button>
        </section>
      </div>
      <section aria-labelledby="papers" className="space-y-3">
        <h2 id="papers" className="text-xl font-bold tracking-tight">{t('Your papers')}</h2>
        {ready && !papers.length ? <Empty className="border border-dashed"><EmptyHeader><EmptyTitle>{t('No papers yet')}</EmptyTitle><EmptyDescription>{t('They are kept here, with your marks.')}</EmptyDescription></EmptyHeader></Empty> : <ul className="space-y-3">{papers.map((p) => <PaperRow key={p.id} paper={p} />)}</ul>}
      </section>
      {skills.length > 0 && <section aria-labelledby="skills" className="space-y-4 rounded-3xl border bg-card p-5 sm:p-6"><div><h2 id="skills" className="text-xl font-bold tracking-tight">{t('How you answer')}</h2><p className="text-sm text-muted-foreground">{t('From your last papers')}</p></div><ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">{skills.map(({ k, percent }) => <li key={k}><Bar name={t(SKILLS[k].name)} percent={percent} /><p className="pt-1 text-sm text-muted-foreground">{t(SKILLS[k].note)}</p></li>)}</ul></section>}
      <CreatePapers open={!!start} start={start ?? undefined} onClose={close} onMade={close} />
    </div>
  );
}
