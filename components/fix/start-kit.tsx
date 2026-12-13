'use client';
import { useState } from 'react';
import { CheckIcon, RotateCcwIcon, XIcon } from 'lucide-react';
import { cn } from 'cn';
import type { Envelope, StartKitResult } from '@/types';
import { HintLadder } from '@/components/maths/hint-ladder';
import { Rich } from '@/components/maths/math-text';
import { VerifyBadge } from '@/components/maths/verify-badge';
import { MicButton } from '@/components/app/mic-button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { startKit } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { topicOfQuestion } from '@/lib/content/topics';
import { practice, storyKind } from '@/lib/practice';
import { log, logOutput } from '@/lib/research';
import { useSettings } from '@/stores/settings';
import { MadeBy, Section } from './shared';

export const CHIP = { given: 'border-good/50 bg-good-soft text-good-text', asked: 'border-warn/60 bg-warn-soft text-warn-text', context: 'border-transparent text-muted-foreground' };
export function StartKit() {
  const t = useT();
  const { workedFirst, set } = useSettings();
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [kit, setKit] = useState<(Envelope<StartKitResult> & { warning?: string }) | null>(null);
  const [words, setWords] = useState('');
  const [marks, setMarks] = useState<Record<number, 'given' | 'asked'>>({});
  const [checked, setChecked] = useState(false);
  const [method, setMethod] = useState<number | null>(null);
  const topic = topicOfQuestion(question);
  const [seed] = useState(() => Math.floor(Math.random() * 1e6));
  const example = workedFirst && kit && topic !== 'other' ? practice(topic, seed, topic === 'word-problems' ? storyKind(question) : undefined) : null;

  const start = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await startKit(question.trim());
      setKit(r);
      setWords(''); setMarks({}); setChecked(false); setMethod(null);
      log({ tool: 'start-kit', action: 'open', topic, note: question });
      logOutput('start-kit', topic, question, `${r.data.firstStepHint}\n${r.data.methods.map((m) => m.text).join('\n')}`, r);
    } catch (e) { setError(e instanceof Error ? t(e.message) : t('Something went wrong. Try again.')); }
    setBusy(false);
  };
  if (!kit)
    return (
      <div className="space-y-4">
        <div className="space-y-2"><Label htmlFor="start-question">{t('The question you cannot start')}</Label><Textarea id="start-question" rows={4} value={question} onChange={(e) => setQuestion(e.target.value)} className="text-base md:text-base" /></div>
        <Label className="font-normal"><Switch checked={workedFirst} onCheckedChange={(v) => set({ workedFirst: v })} /> {t('Show a similar worked example first')}</Label>
        {error && <Alert variant="destructive"><AlertTitle>{t('That did not work')}</AlertTitle><AlertDescription>{t(error)}</AlertDescription></Alert>}
        <div className="flex gap-2"><Button size="lg" onClick={() => void start()} disabled={busy || question.trim().length < 4}>{busy && <Spinner />}{t('Help me start')}</Button><MicButton onText={(v) => setQuestion((q) => (q ? `${q} ${v}` : v))} /></div>
      </div>
    );
  const d = kit.data;
  const parts = d.chips.map((c, i) => ({ ...c, i })).filter((c) => c.role !== 'context');
  const tap = (i: number) => !checked && setMarks((m) => { const next = { ...m }; if (!m[i]) next[i] = 'given'; else if (m[i] === 'given') next[i] = 'asked'; else delete next[i]; return next; });
  const chosen = method === null ? null : d.methods[method];
  return (
    <div className="space-y-9">
      <p className="squared rounded-2xl border p-4 text-[17px] leading-relaxed sm:p-5"><Rich text={question} plain /></p>
      {example && <Section title={t('First, one like it that is already done')}><div className="space-y-2 rounded-2xl border bg-card p-4"><p className="font-medium"><Rich text={example.text} /></p><ol className="list-decimal space-y-1.5 ps-5 text-[15px]">{example.steps.map((s, i) => <li key={i} className="marker:text-muted-foreground"><div className="overflow-x-auto scroll-thin"><Rich text={s} /></div></li>)}</ol></div></Section>}
      <Section title={t('Say it in your own words')}>
        <Label htmlFor="own-words" className="font-normal text-muted-foreground"><Rich text={d.restatePrompt} /></Label>
        <div className="flex items-start gap-2"><Textarea id="own-words" rows={2} value={words} onChange={(e) => setWords(e.target.value)} /><MicButton onText={(v) => setWords((w) => (w ? `${w} ${v}` : v))} /></div>
      </Section>
      {parts.length > 0 && (
        <Section title={t('What do you have, and what must you find?')}>
          <p className="text-sm text-muted-foreground">{t('Tap once for GIVEN, twice for ASKED.')}</p>
          <div className="flex flex-wrap gap-2">
            {parts.map((c) => {
              const m = marks[c.i];
              const right = checked && m === c.role;
              return <button key={c.i} type="button" onClick={() => tap(c.i)} className={cn('inline-flex min-h-11 items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-start text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring', m && CHIP[m])}><span><Rich text={c.text} plain /></span>{m && <span className="text-[11px] font-semibold tracking-wide">{t(m === 'given' ? 'GIVEN' : 'ASKED')}</span>}{checked && (right ? <CheckIcon className="size-4" aria-label={t('Right')} /> : <span className="flex items-center gap-1 text-xs font-medium"><XIcon className="size-4" /> {t(c.role === 'given' ? 'GIVEN' : 'ASKED')}</span>)}</button>;
            })}
          </div>
          {!checked ? <Button variant="outline" size="sm" disabled={!Object.keys(marks).length} onClick={() => { setChecked(true); log({ tool: 'start-kit', action: parts.every((c) => marks[c.i] === c.role) ? 'chips-right' : 'chips-wrong', topic }); }}>{t('Check')}</Button> : <p className="text-sm text-muted-foreground" role="status">{parts.every((c) => marks[c.i] === c.role) ? t('All right. You have read it well.') : t('The right label is shown next to the ones you missed.')}</p>}
        </Section>
      )}
      <Section title={t('Which way will you try?')}>
        <div className="grid gap-2">
          {d.methods.map((m, i) => { const on = method === i; return <button key={i} type="button" aria-pressed={on} onClick={() => { setMethod(i); log({ tool: 'start-kit', action: m.correct ? 'method-right' : 'method-wrong', topic }); }} className={cn('rounded-lg border bg-card px-4 py-3 text-start outline-none hover:border-brand/50 focus-visible:ring-2 focus-visible:ring-ring', on && (m.correct ? 'border-good bg-good-soft' : 'border-warn bg-warn-soft'))}><Rich text={m.text} plain />{on && <span className={cn('block pt-1 text-sm', m.correct ? 'text-good-text' : 'text-warn-text')}><Rich text={m.why} plain /></span>}</button>; })}
        </div>
      </Section>
      {chosen?.correct && <Section title={t('Your first step')}><p className="rounded-2xl border border-brand/40 bg-brand-soft p-4 text-[17px]"><Rich text={d.firstStepHint} /></p><HintLadder hints={d.hints} topic={topic} tool="start-kit" /></Section>}
      <div className="space-y-3"><div className="flex flex-wrap items-center gap-3"><Button variant="outline" onClick={() => setKit(null)}><RotateCcwIcon /> {t('Another question')}</Button>{kit.verification.status !== 'unchecked' && <VerifyBadge value={kit.verification} />}</div><MadeBy engine={kit.engine} warning={kit.warning} /></div>
    </div>
  );
}
