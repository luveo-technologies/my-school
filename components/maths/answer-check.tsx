'use client';
import { useMemo, useState } from 'react';
import { CheckIcon, ScaleIcon } from 'lucide-react';
import type { AnswerMode, TopicId } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useT } from '@/lib/i18n';
import { substituteBack } from '@/lib/math-verify';
import { evaluate, parseExpression, parseStatement, variablesOf } from '@/lib/math/parse';
import { log } from '@/lib/research';
import { Tex } from './math-text';
import { statementTex } from '@/lib/math/diagnose';

interface Props { statement: string; answer: string; mode: AnswerMode; topic: TopicId; tool: string }
const num = (text: string) => {
  const node = parseExpression(text);
  return node ? evaluate(node) : NaN;
};
const near = (a: number, b: number) => Math.abs(a - b) < 0.006;

/** After an answer: put it back in, test a number, or ask if it makes sense. Always free to skip. */
export function AnswerCheck({ statement, answer, mode, topic, tool }: Props) {
  const t = useT();
  const [state, setState] = useState<'ask' | 'open' | 'done' | 'skipped'>('ask');
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const task = useMemo(() => {
    if (topic === 'word-problems') return { kind: 'sense' as const };
    if (mode === 'value' || mode === 'pair') {
      const sides = substituteBack(statement, answer);
      if (sides.length) return { kind: 'sides' as const, ...sides[sides.length - 1], names: [t('Left side'), t('Right side')], ask: t('Put your answer {a} back in. What does each side come to?', { a: answer }) };
      return { kind: 'sense' as const };
    }
    if (mode === 'inequality') {
      const s = parseStatement(statement);
      const a = parseStatement(answer);
      const v = s && variablesOf(s.left, s.right)[0];
      if (s && a && v) {
        const edge = evaluate(a.right!);
        const pick = Math.round(a.op!.startsWith('<') ? edge - 1 : edge + 1);
        return { kind: 'sides' as const, left: evaluate(s.left, { [v]: pick }), right: evaluate(s.right!, { [v]: pick }), equation: s.source, names: [t('Left side'), t('Right side')], ask: t('Your answer says {v} can be {n}. Put it in the question.', { v, n: pick }) };
      }
    }
    if (mode === 'expression') {
      const q = parseExpression(statement);
      const a = parseExpression(answer.slice(answer.lastIndexOf('=') + 1));
      const vars = q && a ? variablesOf(q, a) : [];
      if (q && a && vars.length === 1) return { kind: 'sides' as const, left: evaluate(q, { [vars[0]]: 2 }), right: evaluate(a, { [vars[0]]: 2 }), equation: '', names: [t('The question'), t('Your answer')], ask: t('Put {v} = 2 into the question and into your answer. Do they match?', { v: vars[0] }) };
    }
    return { kind: 'sense' as const };
  }, [answer, mode, statement, t, topic]);

  if (state === 'skipped') return null;
  if (state === 'done') return <p className="flex items-center gap-2 text-sm text-good-text"><CheckIcon className="size-4" /> {t('Checked. That habit is worth marks in the exam.')}</p>;

  const finish = (action: 'done' | 'skipped') => {
    log({ tool, action: 'answer-check', topic, answerCheck: action });
    setState(action);
  };
  const compare = () => {
    if (task.kind !== 'sides') return;
    const [l, r] = [num(left), num(right)];
    if (!near(l, task.left)) return setNote({ ok: false, text: t('Work out {side} again.', { side: task.names[0].toLowerCase() }) });
    if (!near(r, task.right)) return setNote({ ok: false, text: t('Work out {side} again.', { side: task.names[1].toLowerCase() }) });
    finish('done');
  };
  return (
    <section className="space-y-3 rounded-lg border bg-card p-4" aria-label={t('Check your answer')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><ScaleIcon className="size-4 text-brand" /> {t('Check your answer')}</h3>
        <Button variant="ghost" size="sm" onClick={() => finish('skipped')}>{t('Skip')}</Button>
      </div>
      {state === 'ask' && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>{t('It takes ten seconds.')}</span>
          <Button size="sm" onClick={() => setState('open')}>{t('Check it')}</Button>
        </div>
      )}
      {state === 'open' && task.kind === 'sides' && (
        <div className="space-y-3 text-sm">
          <p>{task.ask}</p>
          {task.equation && parseStatement(task.equation) && <Tex tex={statementTex(parseStatement(task.equation)!)} className="text-base" />}
          <div className="grid grid-cols-2 gap-3">
            {[{ name: task.names[0], v: left, set: setLeft }, { name: task.names[1], v: right, set: setRight }].map((f) => (
              <label key={f.name} className="space-y-1.5"><span className="font-medium">{f.name}</span><Input dir="ltr" inputMode="decimal" value={f.v} onChange={(e) => f.set(e.target.value)} className="font-mono" /></label>
            ))}
          </div>
          {note && <p role="status" className="text-warn-text">{note.text}</p>}
          <Button size="sm" onClick={compare} disabled={!left || !right}>{t('Compare')}</Button>
        </div>
      )}
      {state === 'open' && task.kind === 'sense' && (
        <div className="space-y-3 text-sm">
          <p>{topic === 'word-problems' ? t('Read the story again with your answer in it. Is the size sensible, and did you give what was asked, with its unit?') : t('Make a rough guess in your head. Is {a} about the right size, with the right sign?', { a: answer })}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => finish('done')}>{t('Yes, it makes sense')}</Button>
            <Button size="sm" variant="outline" onClick={() => setNote({ ok: false, text: t('Good that you looked. Go back to your last two lines.') })}>{t('No, something is off')}</Button>
          </div>
          {note && <p role="status" className="text-warn-text">{note.text}</p>}
        </div>
      )}
    </section>
  );
}
