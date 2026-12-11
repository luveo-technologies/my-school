'use client';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CheckCircle2Icon, CircleAlertIcon } from 'lucide-react';
import { cn } from 'cn';
import type { Mistake } from '@/types';
import { Button } from '@/components/ui/button';
import { useT } from '@/lib/i18n';
import type { Askable } from '@/lib/math/as-problem';
import { checkAnswer, verifyAnswer } from '@/lib/math-verify';
import { log } from '@/lib/research';
import { useLearning } from '@/stores/learning';
import { AnswerCheck } from './answer-check';
import { HintLadder } from './hint-ladder';
import { MathInput } from './math-input';
import { Rich } from './math-text';
import { ExplainSinhala } from './sinhala';
import { VerifyBadge } from './verify-badge';

const HOW: Record<string, string> = {
  value: 'Your answer', expression: 'Your answer', text: 'Your answer',
  pair: 'Your answer, like x = 2, y = 3', inequality: 'Your answer, like x < 4',
};

/** One question a student can answer: instant check, hints, then the habit of checking. */
export function ProblemCard({ problem: p, tool, source, review, onSolved, footer, className }: { problem: Askable; tool: string; source: Mistake['source']; /** The practice item this question stands for. */ review?: string; onSolved?: (tries: number) => void; footer?: ReactNode; className?: string }) {
  const t = useT();
  const [value, setValue] = useState('');
  const [tries, setTries] = useState(0);
  const [state, setState] = useState<'open' | 'unread' | 'wrong' | 'right'>('open');
  const [level, setLevel] = useState(0);
  const started = useRef(0);
  useEffect(() => { started.current = Date.now(); }, []);
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!value.trim() || state === 'right') return;
    const result = checkAnswer(value, p.mode, p.statement, p.answer);
    if (!result) return setState('unread');
    const n = tries + 1;
    setTries(n);
    setState(result.correct ? 'right' : 'wrong');
    log({ tool, action: result.correct ? 'correct' : 'wrong', topic: p.topic, retries: n - 1, seconds: (Date.now() - started.current) / 1000, note: value });
    if (result.correct) onSolved?.(n);
    else if (n === 1) void useLearning.getState().addMistake({ topic: p.topic, errorType: 'other', question: p.text, source, again: review });
  };
  const explain = p.steps.join('\n');
  return (
    <article className={cn('space-y-4 rounded-2xl border bg-card p-4 sm:p-5', className)}>
      <p className="text-[17px] leading-relaxed"><Rich text={p.text} /></p>
      <form onSubmit={submit} className="space-y-1">
        <MathInput label={t(HOW[p.mode])} value={value} onChange={(v) => { setValue(v); if (state !== 'right') setState('open'); }} onEnter={submit} invalid={state === 'wrong'} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!value.trim() || state === 'right'}>{t('Check')}</Button>
          <p role="status" className="text-sm">
            {state === 'right' && <span className="flex items-center gap-1.5 font-medium text-good-text"><CheckCircle2Icon className="size-4" /> {tries === 1 ? t('Right, first time.') : t('Right.')}</span>}
            {state === 'wrong' && <span className="flex items-center gap-1.5 font-medium text-warn-text"><CircleAlertIcon className="size-4" /> {t('Not yet. Look at your last step again.')}</span>}
            {state === 'unread' && <span className="text-muted-foreground">{t('I could not read that. Use the maths keys above.')}</span>}
          </p>
        </div>
      </form>
      {state === 'right' && <AnswerCheck statement={p.statement} answer={p.answer} mode={p.mode} topic={p.topic} tool={tool} />}
      {state !== 'right' && p.hints && <HintLadder hints={p.hints} topic={p.topic} tool={tool} onLevel={setLevel} />}
      {(state === 'right' || level >= 4) && (
        <details className="rounded-lg border px-4" open={level >= 4 && !p.hints}>
          <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 text-sm font-medium">{t('See the working')} <VerifyBadge value={verifyAnswer(p.statement || p.text, p.answer)} /></summary>
          <ol className="list-decimal space-y-1.5 pb-3 ps-5">{p.steps.map((s, i) => <li key={i} className="marker:text-muted-foreground"><div className="overflow-x-auto scroll-thin"><Rich text={s} /></div></li>)}</ol>
          <ExplainSinhala si={p.explanationSi} text={explain} />
        </details>
      )}
      {footer}
    </article>
  );
}
