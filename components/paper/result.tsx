'use client';
/** The marked paper: the mark, what went well and what did not, and every question with its answer. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, RotateCcwIcon, SparklesIcon, TargetIcon, XIcon } from 'lucide-react';
import { cn } from 'cn';
import type { Paper, PaperPart, PaperQuestion } from '@/types';
import { CreatePapers } from '@/components/daily/create-papers';
import { Bar } from '@/components/daily/papers';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Spinner } from '@/components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useT } from '@/lib/i18n';
import { gradeOf, insight, levelName, marksOf, paperName, resultOf, SKILLS, type Share } from '@/lib/papers/format';
import { tried, unmarked, usePapers } from '@/stores/papers';
import { clockText } from './sitting';
import { choice, numbered, Words } from './question';
import { PaperTitle, PAPERS, PrintMenu } from './paper-page';

const percentOf = (s: Share) => Math.round((s.got / s.max) * 100);
type Show = 'wrong' | 'all' | 'mark';

export function Result({ paper, onPrint }: { paper: Paper; onPrint: (v: 'questions' | 'answers') => void }) {
  const t = useT();
  const router = useRouter();
  const s = paper.sitting!;
  const marking = usePapers((x) => x.marking[paper.id]);
  const open = unmarked(paper);
  const [show, setShow] = useState<Show>(open.length && !marking ? 'mark' : 'wrong');
  const [more, setMore] = useState(false);
  const { percent, got, max, parts } = resultOf(paper, s.marks);
  // Good topics can hide a part of the paper that was left empty.
  const lost = parts.length > 1 ? paper.parts[parts.map((p, i) => ({ i, share: p.max ? p.got / p.max : 1 })).filter((p) => p.share < 0.5).sort((a, b) => a.share - b.share)[0]?.i ?? -1] : undefined;
  const { topics, skills } = insight(paper, s);
  const grade = gradeOf(percent, paper.wish.standard);
  const weak = topics.filter((x) => percentOf(x) < 65).slice(0, 5);
  const best = topics.filter((x) => percentOf(x) >= 65).at(-1);
  const rows = numbered(paper);
  const wrong = rows.filter(({ q, part }) => { const m = s.marks[q.id]; return m && m.got < marksOf(q, part) && (part.answer === part.questions.length || tried(q, s)); });
  const list = show === 'all' ? rows : show === 'mark' ? rows.filter(({ q }) => q.kind === 'written' && (open.includes(q) || s.marks[q.id]?.by === 'student')) : wrong;
  return (
    <main className="mx-auto w-full max-w-4xl space-y-8 px-3 pt-3 pb-16 sm:px-6">
      <Button asChild variant="ghost" className="-ms-2 mb-0"><Link href={PAPERS}><ArrowLeftIcon className="rtl:rotate-180" /> {t('Your papers')}</Link></Button>
      <header className="grid gap-6 rounded-3xl border bg-card p-6 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-9 sm:p-8">
        <div className={cn('grid size-36 place-content-center rounded-full text-center text-[#14204f]', open.length ? 'bg-[#93a8ff]' : percent >= 65 ? 'bg-[#58dcb5]' : percent >= 35 ? 'bg-[#ffc83d]' : 'bg-[#ff9478]')}><p className="text-5xl leading-none font-extrabold">{open.length ? '…' : grade}</p><p className="mt-1 text-lg leading-tight font-bold tabular-nums">{percent}%{open.length > 0 && <span className="block text-sm">{t('so far')}</span>}</p></div>
        <div className="space-y-3">
          <div><p className="font-semibold text-muted-foreground">{levelName(paper.wish, t)} · {t('{a} of {b} marks', { a: got, b: max })} · {clockText(s.used)}</p><h1 className="text-2xl leading-tight font-bold tracking-tight sm:text-3xl"><PaperTitle paper={paper} /></h1></div>
          {marking ? <p role="status" className="flex items-center gap-2.5 font-medium text-brand"><Spinner className="size-5" /> {t('The AI is marking your written answers. {n} to go.', { n: open.length })}</p>
            : open.length ? <p className="font-medium text-warn-text">{t(open.length === 1 ? '1 written answer still needs marks. Compare it with the mark scheme below.' : '{n} written answers still need marks. Compare them with the mark scheme below.', { n: open.length })}</p>
            : <p className="text-[17px]">{weak.length ? <>{t('Work on this next')}: <strong>{weak.slice(0, 2).map((w) => t(w.key)).join(', ')}</strong>.</> : lost ? <>{t('Most marks were lost in')} <strong>{paperName(lost, t)}</strong>. {t(lost.kind === 'mcq' ? 'Read every choice before you pick one.' : 'Write an answer for every part, also a short one.')}</> : t('No weak topics in this paper. Try a longer one next.')}{best && weak.length > 0 && <> {t('Strongest')}: <strong>{t(best.key)}</strong>.</>}</p>}
          <p className="text-sm text-muted-foreground">{t('The grade is only a guide. The real exam has other questions.')}</p>
          <div className="flex flex-wrap gap-2 pt-1"><Button onClick={() => setMore(true)}><TargetIcon /> {t('Make a paper from my mistakes')}</Button><Button variant="outline" onClick={() => { usePapers.getState().again(paper.id); window.scrollTo(0, 0); }}><RotateCcwIcon /> {t('Do this paper again')}</Button><PrintMenu onPrint={onPrint} size="default" /></div>
        </div>
      </header>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="space-y-4 rounded-3xl border bg-card p-5 sm:p-6"><h2 className="text-lg font-bold">{t('Topics')}</h2><ul className="space-y-3">{topics.slice(0, 8).map((x) => <li key={x.key}><Bar name={t(x.key)} percent={percentOf(x)} note={t(x.max === 1 ? '{p}% of 1 question' : '{p}% of {n} questions', { p: percentOf(x), n: x.max })} /></li>)}</ul></section>
        <section className="space-y-4 rounded-3xl border bg-card p-5 sm:p-6"><h2 className="text-lg font-bold">{t('How you answer')}</h2><ul className="space-y-3">{skills.map((x) => { const k = SKILLS[x.key as keyof typeof SKILLS]; return <li key={x.key}><Bar name={t(k.name)} percent={percentOf(x)} /><p className="pt-1 text-sm text-muted-foreground">{t(k.note)}</p></li>; })}</ul>{paper.parts.length > 1 && <dl className="space-y-1 border-t pt-4 text-[15px]">{parts.map((p, i) => <div key={p.id} className="flex justify-between gap-3"><dt>{paperName(paper.parts[i], t)}</dt><dd className="font-semibold tabular-nums">{p.got}/{p.max}</dd></div>)}</dl>}</section>
      </div>
      <section aria-labelledby="answers" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="answers" className="text-xl font-bold tracking-tight">{t('Questions and answers')}</h2><ToggleGroup type="single" variant="outline" value={show} onValueChange={(v) => v && setShow(v as Show)} aria-label={t('Which questions?')}>{(open.length > 0 || show === 'mark') && <ToggleGroupItem value="mark" className="px-4">{t('To mark')}{open.length ? ` (${open.length})` : ''}</ToggleGroupItem>}<ToggleGroupItem value="wrong" className="px-4">{t('Not full marks')} ({wrong.length})</ToggleGroupItem><ToggleGroupItem value="all" className="px-4">{t('All')}</ToggleGroupItem></ToggleGroup></div>
        {!list.length && <p className="rounded-3xl border border-dashed p-6 text-center text-muted-foreground">{show === 'wrong' ? t('Nothing is wrong here. Well done!') : t('Everything is marked.')}</p>}
        <ol className="space-y-4">{list.map(({ q, part, no }) => <Marked key={q.id} paper={paper} part={part} q={q} no={no} />)}</ol>
      </section>
      <CreatePapers open={more} start={{ from: 'weak', standard: paper.wish.standard, grade: paper.wish.grade }} onClose={() => setMore(false)} onMade={() => router.push(PAPERS)} />
    </main>
  );
}
function Marked({ paper, part, q, no }: { paper: Paper; part: PaperPart; q: PaperQuestion; no: number }) {
  const t = useT();
  const s = paper.sitting!;
  const mark = s.marks[q.id];
  const max = marksOf(q, part);
  const busy = usePapers((x) => x.marking[paper.id]) && !mark;
  const badge = <span className={cn('shrink-0 rounded-full px-3 py-1 text-sm font-bold tabular-nums', !mark ? 'bg-warn-soft text-warn-text' : mark.got >= max ? 'bg-good-soft text-good-text' : 'bg-muted')}>{busy ? <Spinner className="size-4" /> : mark ? `${mark.got}/${max}` : `?/${max}`}</span>;
  if (q.kind === 'mcq') {
    const mine = s.picks[q.id];
    return (
      <li className="space-y-3 rounded-3xl border bg-card p-4 sm:p-6">
        <div className="flex items-start gap-3 text-[17px] leading-relaxed"><span className="font-bold tabular-nums">{no}.</span><Words text={q.prompt} className="flex-1 font-medium" />{badge}</div>
        <ul className="space-y-1.5">{q.options.map((o, i) => (i === q.right || i === mine) && <li key={i} className={cn('flex items-center gap-3 rounded-xl px-3 py-2', i === q.right ? 'bg-good-soft' : 'bg-[#ff7a59]/15')}>{i === q.right ? <CheckIcon className="size-5 shrink-0 text-good-text" strokeWidth={3} aria-hidden /> : <XIcon className="size-5 shrink-0 text-coral-text" strokeWidth={3} aria-hidden />}<span>{choice(i)} <Words text={o} /></span><span className="ms-auto shrink-0 text-sm text-muted-foreground">{i === q.right ? (i === mine ? t('Your answer, right') : t('The right answer')) : t('Your answer')}</span></li>)}{mine === undefined && <li className="px-3 text-sm text-muted-foreground">{t('You did not answer this one.')}</li>}</ul>
        {q.why && <p className="px-1 text-[15px] text-muted-foreground"><Words text={q.why} /></p>}
      </li>
    );
  }
  let line = 0;
  const empty = !tried(q, s);
  return (
    <li className="space-y-5 rounded-3xl border bg-card p-4 sm:p-6">
      <div className="flex items-start gap-3 text-[17px] leading-relaxed"><span className="font-bold tabular-nums">{no}.</span><Words text={q.prompt || q.parts[0].ask} className="flex-1 font-medium" />{badge}</div>
      {s.photos[q.id]?.length > 0 && <div className="flex flex-wrap gap-3">{s.photos[q.id].map((p, i) => <a key={i} href={`data:${p.mime};base64,${p.data}`} download={`answer-${no}-${i + 1}.jpg`}><img src={`data:${p.mime};base64,${p.data}`} alt={t('Your photo {n}', { n: i + 1 })} className="max-h-80 rounded-xl border" /></a>)}</div>}
      {q.parts.map((p) => {
        const wrote = [s.texts[p.id]?.trim(), s.texts[`${p.id}=`]?.trim()].filter(Boolean).join('\n');
        return (
          <div key={p.id} className="space-y-2.5">
            {(q.prompt || q.parts.length > 1) && <p className="flex gap-3 leading-relaxed"><span className="font-semibold">{p.label}</span><Words text={p.ask} className="flex-1" /></p>}
            {wrote ? <div className="rounded-2xl border-s-4 border-brand bg-brand-soft px-4 py-3"><p className="text-sm font-semibold text-muted-foreground">{t('Your answer')}</p><p className="bidi whitespace-pre-line">{wrote}</p></div> : !empty && !s.photos[q.id]?.length && <p className="text-sm text-muted-foreground">{t('You wrote nothing here.')}</p>}
            <div className="rounded-2xl bg-muted px-4 py-3">
              <p className="mb-1.5 text-sm font-semibold text-muted-foreground">{empty ? t('Mark scheme') : t('Mark scheme: tick what is in your answer')}</p>
              <ul className="space-y-1">{p.points.map((x) => { const i = line++; const on = !!mark?.ticks?.[i]; return <li key={i}><label className={cn('flex gap-3 rounded-lg py-1', !empty && 'cursor-pointer')}><Checkbox className="mt-1" checked={on} disabled={empty} onCheckedChange={(v) => usePapers.getState().tick(paper.id, q, i, v === true)} /><Words text={x.text} className="flex-1" /><span className="shrink-0 text-sm font-semibold text-muted-foreground tabular-nums">{x.marks}</span></label></li>; })}</ul>
              {p.answer && p.points.length > 1 && !p.check && <details className="mt-2 text-[15px]"><summary className="cursor-pointer font-semibold text-brand">{t('A full answer')}</summary><p className="pt-2"><Words text={p.answer} /></p></details>}
            </div>
          </div>
        );
      })}
      {mark && (mark.good?.length || mark.fix?.length) ? <div className="grid gap-3 rounded-2xl border p-4 sm:grid-cols-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground sm:col-span-2"><SparklesIcon className="size-4" aria-hidden /> {t('Marked by the AI. It can be wrong, so change a tick if you do not agree.')}</p>
        {!!mark.good?.length && <div><h4 className="font-bold text-good-text">{t('Good')}</h4><ul className="list-disc space-y-1 ps-5">{mark.good.map((x) => <li key={x}><Words text={x} /></li>)}</ul></div>}
        {!!mark.fix?.length && <div><h4 className="font-bold text-coral-text">{t('To make it better')}</h4><ul className="list-disc space-y-1 ps-5">{mark.fix.map((x) => <li key={x}><Words text={x} /></li>)}</ul></div>}
      </div> : null}
      {!mark && !busy && !empty && <Button size="sm" variant="outline" onClick={() => usePapers.getState().tick(paper.id, q, -1, false)}>{t('None of these is in my answer')} <ArrowRightIcon className="rtl:rotate-180" /></Button>}
    </li>
  );
}
