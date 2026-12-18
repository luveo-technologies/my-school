'use client';
/** The paper for a printer or a PDF: black on white, with lines to write on. */
import type { Paper } from '@/types';
import { useT } from '@/lib/i18n';
import { levelName, maxOf, paperName } from '@/lib/papers/format';
import { choice, numbered, Words } from './question';
import { PaperTitle, timeText } from './paper-page';

const Lines = ({ n }: { n: number }) => <div aria-hidden>{Array.from({ length: n }, (_, i) => <div key={i} className="h-[8.5mm] border-b border-[#999]" />)}</div>;
export function PrintPaper({ paper, answers }: { paper: Paper; answers: boolean }) {
  const t = useT();
  const all = numbered(paper);
  return (
    <div className="hidden bg-white text-[11.5pt] leading-[1.45] text-black print:block">
      <header className="border-b-2 border-black pb-3 text-center"><p className="font-semibold">{levelName(paper.wish, t)} · {t('Model paper')}</p><h1 className="text-[17pt] font-bold"><PaperTitle paper={paper} /></h1><p>{timeText(paper.minutes[0] + paper.minutes[1], t)}</p>{!answers && <p className="mt-3 text-start">{t('Name')}: ______________________________</p>}</header>
      {paper.parts.map((part) => (
        <section key={part.id} className="pt-5">
          <h2 className="break-after-avoid text-[13pt] font-bold">{paperName(part, t)}</h2>
          <p className="break-after-avoid pb-3 italic">{part.answer === part.count ? t('Answer all the questions.') : t('Answer {a} of the {b} questions.', { a: part.answer, b: part.count })} ({t('{n} marks', { n: maxOf(part) })})</p>
          <ol className="space-y-4">{all.filter((x) => x.part === part).map(({ q, no }) => (
            <li key={q.id} className={q.kind === 'mcq' || answers ? 'break-inside-avoid' : ''}>
              <div className="flex gap-2"><span className="w-7 shrink-0 font-semibold">{no}.</span><div className="flex-1">{q.prompt && <Words text={q.prompt} />}
                {q.kind === 'mcq' ? <ol className="grid grid-cols-2 gap-x-6 pt-1">{q.options.map((o, i) => <li key={i} className={answers && i === q.right ? 'font-bold underline' : ''}>{choice(i)} <Words text={o} /></li>)}</ol>
                  : q.parts.map((p) => <div key={p.id} className="break-inside-avoid pt-2"><p className="flex gap-2">{p.label && <span>{p.label}</span>}<Words text={p.ask} className="flex-1" /><span className="shrink-0">[{p.marks}]</span></p>{answers ? <ul className="mt-1 list-disc bg-[#f2f2f2] py-1.5 ps-7 pe-2">{p.points.map((x, i) => <li key={i}><Words text={x.text} /> ({x.marks})</li>)}</ul> : <Lines n={part.kind === 'short' ? 2 : Math.min(14, Math.max(2, Math.round(p.marks * (part.marks > 40 ? 0.35 : 1))))} />}</div>)}
              </div></div>
            </li>
          ))}</ol>
        </section>
      ))}
    </div>
  );
}
