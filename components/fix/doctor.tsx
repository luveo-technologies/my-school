'use client';
import { useRef, useState } from 'react';
import { CameraIcon, CheckIcon, ImageIcon, KeyboardIcon, PenLineIcon, RotateCcwIcon, XIcon } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from 'cn';
import type { DoctorResult, Envelope } from '@/types';
import { MathInput, WorkingInput } from '@/components/maths/math-input';
import { Rich, Tex } from '@/components/maths/math-text';
import { ProblemCard } from '@/components/maths/problem-card';
import { ExplainSinhala } from '@/components/maths/sinhala';
import { SketchPad } from '@/components/maths/sketch-pad';
import { VerifyBadge } from '@/components/maths/verify-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { mistakeDoctor, useHasAi } from '@/lib/api';
import { ERROR_NAMES } from '@/lib/config';
import { shrinkImage, splitDataUrl } from '@/lib/files';
import { useT, useTopicName } from '@/lib/i18n';
import { modeOf } from '@/lib/math/as-problem';
import { statementTex } from '@/lib/math/diagnose';
import { parseStatement } from '@/lib/math/parse';
import { log, logOutput } from '@/lib/research';
import { hintsForQuestion } from '@/lib/tutor/start-kit';
import { useLearning } from '@/stores/learning';
import { useSettings } from '@/stores/settings';
import { MadeBy, Section } from './shared';

type Way = 'type' | 'photo' | 'draw';
/** A line with maths in it is set as maths; anything else stays as the student wrote it. */
export function Line({ text }: { text: string }) {
  if (text.includes('$')) return <Rich text={text} plain />;
  // "Solve 3(x - 2) = 9" is an instruction and then maths. Only the second part is a formula.
  const [, words = '', maths = text] = text.match(/^((?:[A-Za-z]{3,}[\s:]+)+)(.*\d.*)$/) ?? [];
  if (words && !/[A-Za-z]{3,}/.test(maths) && parseStatement(maths)) return <>{words} <Tex tex={statementTex(parseStatement(maths)!)} /></>;
  const s = /[A-Za-z]{4,}/.test(text) ? null : parseStatement(text);
  return s ? <Tex tex={`${text.trim().startsWith('=') ? '= ' : ''}${statementTex(s)}`} /> : <span dir="auto">{text}</span>;
}

export function MistakeDoctor({ initial = '' }: { initial?: string }) {
  const t = useT();
  const hasAi = useHasAi();
  const [way, setWay] = useState<Way>('type');
  const [question, setQuestion] = useState(initial);
  const [working, setWorking] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(Envelope<DoctorResult> & { warning?: string }) | null>(null);
  const [error, setError] = useState('');
  const top = useRef<HTMLDivElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const album = useRef<HTMLInputElement>(null);

  const photo = async (f?: File) => {
    if (!f) return;
    try { setImage(await shrinkImage(f)); } catch (e) { toast.error(e instanceof Error ? t(e.message) : t('That picture could not be opened.')); }
  };
  const check = async (q = question, w = working) => {
    setBusy(true);
    setError('');
    const started = Date.now();
    try {
      const r = await mistakeDoctor(q.trim(), w.split('\n').map((x) => x.trim()).filter(Boolean), way === 'type' || !image ? undefined : splitDataUrl(image));
      setResult(r);
      const d = r.data;
      if (d.firstErrorStep) void useLearning.getState().addMistake({ topic: d.topic, errorType: d.errorType, question: d.question, source: 'doctor' });
      log({ tool: 'mistake-doctor', action: d.firstErrorStep ? 'found-mistake' : 'all-right', topic: d.topic, errorType: d.firstErrorStep ? d.errorType : undefined, verification: r.verification.status, seconds: (Date.now() - started) / 1000, note: `${q}\n${w}` });
      logOutput('mistake-doctor', d.topic, `${q}\n${w}`, `${d.explanation}\n${d.fix}`, r);
      setTimeout(() => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('Something went wrong. Try again.'));
    }
    setBusy(false);
  };
  const ready = way === 'type' ? !!question.trim() && !!working.trim() : !!image;
  if (result) return <div ref={top} className="scroll-mt-32"><Report result={result} onAgain={() => { setResult(null); setWorking(''); setQuestion(''); setImage(null); }} onEdit={() => setResult(null)} /></div>;
  return (
    <div className="space-y-5">
      <ToggleGroup type="single" variant="outline" value={way} onValueChange={(v) => { if (v) { setWay(v as Way); setImage(null); } }} aria-label={t('How to give your working')} className="max-sm:w-full">
        <ToggleGroupItem value="type" className="px-4 max-sm:flex-auto max-sm:px-2"><KeyboardIcon /> {t('Type')}</ToggleGroupItem>
        <ToggleGroupItem value="photo" className="px-4 max-sm:flex-auto max-sm:px-2"><CameraIcon /> {t('Photo')}</ToggleGroupItem>
        <ToggleGroupItem value="draw" className="px-4 max-sm:flex-auto max-sm:px-2"><PenLineIcon /> {t('Draw')}</ToggleGroupItem>
      </ToggleGroup>
      {way !== 'type' && !hasAi && <Alert><AlertTitle>{t('Reading handwriting needs an AI key')}</AlertTitle><AlertDescription>{t('Without one, please type your lines. Typed working is checked on this device and works offline.')}</AlertDescription></Alert>}
      <MathInput label={way === 'type' ? t('The question') : t('The question (if it is not in the picture)')} value={question} onChange={setQuestion} keys={false} />
      {way === 'type' && <WorkingInput label={t('Your working, one step on each line')} value={working} onChange={setWorking} />}
      {way === 'photo' && (
        image ? <figure className="relative overflow-hidden rounded-lg border bg-muted"><img src={image} alt={t('Your working')} className="mx-auto max-h-96" /><Button variant="secondary" size="icon-sm" className="absolute end-2 top-2" aria-label={t('Remove picture')} onClick={() => setImage(null)}><XIcon /></Button></figure> : (
          <div className="flex flex-wrap items-center justify-center gap-3 rounded-lg border border-dashed px-4 py-12" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void photo(e.dataTransfer.files[0]); }}>
            <Button onClick={() => camera.current?.click()}><CameraIcon /> {t('Take a photo')}</Button>
            <Button variant="outline" onClick={() => album.current?.click()}><ImageIcon /> {t('Choose a picture')}</Button>
            <p className="w-full text-center text-sm text-muted-foreground">{t('Write one step on each line and keep the page flat.')}</p>
          </div>
        )
      )}
      {way === 'draw' && <SketchPad onChange={setImage} />}
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={album} type="file" accept="image/*" className="hidden" onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = ''; }} />
      {error && <Alert variant="destructive"><AlertTitle>{t('I could not check that')}</AlertTitle><AlertDescription>{t(error)}</AlertDescription></Alert>}
      <div className="flex flex-wrap gap-2">
        <Button size="lg" onClick={() => void check()} disabled={!ready || busy || (way !== 'type' && !hasAi)}>{busy && <Spinner />}{t('Find my mistake')}</Button>
      </div>
    </div>
  );
}

function Report({ result, onAgain, onEdit }: { result: Envelope<DoctorResult> & { warning?: string }; onAgain: () => void; onEdit: () => void }) {
  const t = useT();
  const topicName = useTopicName();
  const locale = useSettings((s) => s.locale);
  const { data: d } = result;
  const [fix, setFix] = useState(false);
  const wrong = d.firstErrorStep;
  const similar = d.similarQuestion;
  return (
    <div className="space-y-8">
      <Section title={wrong ? t('Step {n} is where it went wrong', { n: wrong }) : t('No mistake in these lines')} aside={<div className="flex flex-wrap gap-1.5">{d.topic !== 'other' && <Badge variant="secondary">{topicName(d.topic)}</Badge>}{wrong && d.errorType !== 'other' && <Badge variant="outline">{t(ERROR_NAMES[d.errorType])}</Badge>}</div>}>
        <div className="squared overflow-hidden rounded-2xl border">
          {d.question && <p className="border-b bg-card/80 px-4 py-3 text-sm text-muted-foreground"><Line text={d.question} /></p>}
          <ol>
            {d.steps.map((s) => {
              const first = s.n === wrong;
              const after = !!wrong && s.n > wrong;
              return (
                <li key={s.n} className={cn('grid grid-cols-[auto_1fr] items-start gap-x-3.5 px-4 py-3', first && 'border-y-2 border-warn bg-warn-soft', after && 'opacity-55')}>
                  <span className={cn('mt-0.5 grid size-6.5 place-items-center rounded-full text-xs font-semibold tabular-nums', first ? 'bg-warn text-black' : after ? 'border text-muted-foreground' : 'bg-good-soft text-good-text')}>{first ? <XIcon className="size-4" aria-label={t('Wrong')} /> : after ? s.n : <CheckIcon className="size-4" aria-label={t('Right')} />}</span>
                  <div className="min-w-0"><p className="overflow-x-auto scroll-thin text-lg"><Line text={s.studentText} /></p>{(first || after) && s.note && <p className={cn('text-sm', first ? 'text-warn-text' : 'text-muted-foreground')}><Rich text={s.note} plain /></p>}</div>
                </li>
              );
            })}
          </ol>
        </div>
        <div className="space-y-1.5 text-[17px] leading-relaxed"><p><Rich text={locale === 'si' && d.explanationSi ? d.explanationSi : d.explanation} /></p>{locale !== 'si' && <ExplainSinhala si={d.explanationSi} text={d.explanation} />}</div>
        {wrong && (fix ? (
          <div className={cn('space-y-2 rounded-2xl border p-4 animate-in fade-in', result.verification.status === 'check' ? 'border-warn/60 bg-warn-soft/50' : 'border-good/40 bg-good-soft/50')}>
            <div className="flex flex-wrap items-center gap-3"><h3 className="font-medium">{t('The fix')}</h3><VerifyBadge value={result.verification} /></div>
            <ol className="space-y-1.5">{d.fix.split('\n').map((l, i) => <li key={i} className="overflow-x-auto scroll-thin"><Rich text={l} /></li>)}</ol>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3"><Button onClick={() => { setFix(true); log({ tool: 'mistake-doctor', action: 'show-fix', topic: d.topic }); }}>{t('Show me the fix')}</Button><Button variant="ghost" onClick={onEdit}>{t('I want to fix it myself')}</Button></div>
        ))}
        {!wrong && <VerifyBadge value={result.verification} />}
        <MadeBy engine={result.engine} warning={result.warning} />
      </Section>
      {similar.text && (!wrong || fix) && (
        <Section title={t('Now try one like it')}>
          <ProblemCard problem={{ id: similar.text, topic: d.topic, text: similar.text, mode: modeOf(similar.answer), statement: similar.text, answer: similar.answer, hints: hintsForQuestion(similar.text, d.topic) ?? laddered(similar.steps, t), steps: similar.steps }} tool="similar-question" source="practice" />
        </Section>
      )}
      <Button variant="outline" onClick={onAgain}><RotateCcwIcon /> {t('Check another question')}</Button>
    </div>
  );
}
/** Hint levels made from worked steps, for questions the built-in hints cannot read. */
export const laddered = (steps: string[], t: (s: string) => string): string[] => [t('Read the question again. What are you asked to find?'), t('Which rule from class looks like this question?'), steps[0] ?? '', steps.join('\n')];
