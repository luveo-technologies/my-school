'use client';
import type { FormulaCard as Card } from '@/lib/content/formulas';
import { useT } from '@/lib/i18n';
import { ExplainSinhala } from './sinhala';
import { Rich, Tex } from './math-text';
import { SaveFormula } from './save-formula';

/** Name, formula, why it works, when to use it, and one worked example. */
export function FormulaCard({ card }: { card: Card }) {
  const t = useT();
  return (
    <article className="flex flex-col rounded-2xl border bg-card">
      <header className="flex items-start justify-between gap-3 px-4 pt-4">
        <h3 className="font-semibold">{card.name}</h3>
        <SaveFormula id={card.id} className="shrink-0" />
      </header>
      <div className="squared mx-4 mt-3 grid min-h-20 place-items-center rounded-lg border px-3 py-4 text-lg"><Tex tex={card.tex} block className="text-center" /></div>
      <dl className="space-y-3 p-4 text-[15px]">
        <div><dt className="text-sm font-medium text-brand">{t('Why it works')}</dt><dd><Rich text={card.why} /></dd></div>
        <div><dt className="text-sm font-medium text-brand">{t('When to use it')}</dt><dd><Rich text={card.when} /></dd></div>
      </dl>
      <details className="group mt-auto border-t px-4 text-[15px]">
        <summary className="flex min-h-11 cursor-pointer items-center rounded-sm text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">{t('Worked example')}</summary>
        <div className="space-y-1.5 pb-4">
          <p><Rich text={card.example.question} /></p>
          {card.example.working.map((line, i) => <p key={i} className="overflow-x-auto scroll-thin border-s-2 ps-3"><Rich text={line} plain /></p>)}
        </div>
      </details>
      {card.whySi && <div className="border-t px-4 py-2"><ExplainSinhala si={card.whySi} text={card.why} /></div>}
    </article>
  );
}
