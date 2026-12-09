'use client';
import { useMemo, useRef, useState } from 'react';
import { ArrowRightIcon, CheckIcon, MessageCircleQuestionIcon, RotateCcwIcon, XIcon } from 'lucide-react';
import { cn } from 'cn';
import type { QuizContent, QuizQuestion } from '@/types';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { AnswerCheck } from '@/components/maths/answer-check';
import { HintLadder } from '@/components/maths/hint-ladder';
import { MathInput } from '@/components/maths/math-input';
import { Rich } from '@/components/maths/math-text';
import { ProblemCard } from '@/components/maths/problem-card';
import { ExplainSinhala } from '@/components/maths/sinhala';
import { VerifyBadge } from '@/components/maths/verify-badge';
import { useT, useTopicName } from '@/lib/i18n';
import { toneVar } from '@/lib/tone';
import { checkAnswer, verifyAnswer } from '@/lib/math-verify';
import { practice } from '@/lib/practice';
import { log } from '@/lib/research';
import { reviewId } from '@/lib/storage/db';
import { useLearning } from '@/stores/learning';
import { useSettings } from '@/stores/settings';

export interface Draft { picked: string[]; text: string }
export type Reply = Draft & { right: boolean };
export const NO_REPLY: Draft = { picked: [], text: '' };
/** Null when a typed answer could not be read. */
export function isRight(q: QuizQuestion, { picked, text }: Draft): boolean | null {
  if (q.kind === 'short') return checkAnswer(text, q.answerMode ?? 'value', q.statement ?? '', q.answer ?? '')?.correct ?? null;
  return picked.length === q.correct!.length && q.correct!.every((id) => picked.includes(id));
}
const rightText = (q: QuizQuestion) => (q.kind === 'short' ? (q.answer ?? '') : (q.options ?? []).filter((o) => q.correct?.includes(o.id)).map((o) => o.text).join(', '));

interface Props { content: QuizContent; courseId: string; title: string; sceneId: string; onAsk: (text: string) => void; onNext?: () => void }
export function QuizView({ content, courseId, title, sceneId, onAsk, onNext }: Props) {
  const t = useT();
  const exam = useSettings((s) => s.examMode);
  const past = useLearning((s) => s.results.filter((r) => r.courseId === courseId && r.sceneId === sceneId).at(-1));
  const [at, setAt] = useState(-1);
  const [replies, setReplies] = useState<Record<string, Reply>>({});
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [unread, setUnread] = useState(false);
  const started = useRef(0);
  const { questions } = content;
  const q = questions[at];
  const reply = q && replies[q.id];
  const total = questions.reduce((n, x) => n + x.points, 0);
  const score = questions.reduce((n, x) => n + (replies[x.id]?.right ? x.points : 0), 0);
  const wrong = questions.filter((x) => replies[x.id] && !replies[x.id].right);

  const begin = () => { setAt(0); setReplies({}); setPicked([]); setText(''); started.current = Date.now(); log({ tool: 'quiz', action: 'start', topic: questions[0].topic }); };
  const next = () => {
    setPicked([]);
    setText('');
    setUnread(false);
    if (at + 1 === questions.length) {
      const seconds = (Date.now() - started.current) / 1000;
      void useLearning.getState().addResult({ courseId, sceneId, score, total, seconds: Math.round(seconds), wrongTopics: [...new Set(wrong.map((x) => x.topic))] });
      log({ tool: 'quiz', action: 'finish', seconds, note: `${score}/${total}` });
    }
    setAt(at + 1);
  };
  const submit = () => {
    if (!q || reply) return;
    const right = isRight(q, { picked, text });
    if (right === null) return setUnread(true);
    setUnread(false);
    setReplies({ ...replies, [q.id]: { picked, text, right } });
    log({ tool: 'quiz', action: right ? 'correct' : 'wrong', topic: q.topic, retries: 0, note: text });
    if (right) void useLearning.getState().gotRight([reviewId(q.topic, q.prompt)]);
    else void useLearning.getState().addMistake({ topic: q.topic, errorType: 'other', question: q.prompt, source: 'quiz', item: q, lessonId: courseId, lesson: title });
  };
  const askWhy = (x: QuizQuestion) => {
    const r = replies[x.id];
    const gave = x.kind === 'short' ? r.text : (x.options ?? []).filter((o) => r.picked.includes(o.id)).map((o) => o.text).join(', ');
    onAsk(`Why is ${gave || 'my answer'} wrong for: ${x.prompt}`);
  };

  if (at < 0)
    return (
      <div style={toneVar('sun')} className="on-cover cover-lines grid min-h-full place-items-center px-5 py-10">
      <div className="max-w-md space-y-4 text-center">
        <h2 className="text-3xl font-bold tracking-tight">{t('Quick check')}</h2>
        <p className="text-muted-foreground">{t('{n} questions. {marks} marks.', { n: questions.length, marks: total })} {exam ? t('Exam mode is on: no hints and no calculator.') : t('Hints are free to use.')}</p>
        {past && <p className="text-sm">{t('Last time: {score} of {total}', { score: past.score, total: past.total })}</p>}
        <Button size="lg" onClick={begin}>{past ? t('Try again') : t('Start')}</Button>
      </div>
      </div>
    );
  if (!q) return <Results {...{ questions, replies, score, total, askWhy, onNext, again: begin }} />;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-5 sm:px-6 sm:py-7">
      <div className="flex items-center gap-3 text-sm text-muted-foreground"><Progress aria-label={t('Questions done')} value={((at + (reply ? 1 : 0)) / questions.length) * 100} className="h-1.5" /> <span className="shrink-0 tabular-nums">{at + 1} / {questions.length}</span></div>
      <h2 className="text-lg leading-relaxed font-medium"><Rich text={q.prompt} /></h2>
      <Fields q={q} draft={{ picked, text }} onChange={(d) => { setPicked(d.picked); setText(d.text); }} onEnter={() => (reply ? next() : submit())} reply={reply} exam={exam} />
      {unread && <p role="status" className="text-sm text-warn-text">{t('I could not read that. Use the maths keys above.')}</p>}
      {reply && !exam && (
        <div className="space-y-3 animate-in fade-in" role="status">
          <p className={cn('font-medium', reply.right ? 'text-good-text' : 'text-warn-text')}>{reply.right ? t('Right.') : t('Not this time.')}</p>
          {!reply.right && <Why q={q} onAsk={() => askWhy(q)} />}
          {reply.right && q.kind === 'short' && q.statement && <AnswerCheck statement={q.statement} answer={q.answer!} mode={q.answerMode ?? 'value'} topic={q.topic} tool="quiz" />}
        </div>
      )}
      {reply && exam && <p role="status" className="text-sm text-muted-foreground">{t('Saved. You will see the answers at the end.')}</p>}
      <div className="flex flex-wrap items-start justify-between gap-3">
        {!reply && !exam ? <HintLadder key={q.id} hints={q.hints} topic={q.topic} tool="quiz" className="min-w-0 flex-1" /> : <span />}
        {reply ? <Button onClick={next} autoFocus>{at + 1 === questions.length ? t('See results') : t('Next question')} <ArrowRightIcon className="rtl:rotate-180" /></Button> : <Button onClick={submit} disabled={q.kind === 'short' ? !text.trim() : !picked.length}>{t('Check')}</Button>}
      </div>
    </div>
  );
}
export function Fields({ q, draft, onChange, onEnter, reply, exam }: { q: QuizQuestion; draft: Draft; onChange: (d: Draft) => void; onEnter: () => void; reply?: Reply; exam?: boolean }) {
  const t = useT();
  const { picked } = draft;
  const multiple = q.kind === 'multiple';
  if (q.kind === 'short') return <MathInput label={t('Your answer')} value={draft.text} onChange={(text) => onChange({ ...draft, text })} onEnter={onEnter} invalid={reply && !reply.right} />;
  return (
    <fieldset className="space-y-2" disabled={!!reply}>
      <legend className="sr-only">{multiple ? t('Choose every right answer') : t('Choose one answer')}</legend>
      {multiple && <p className="text-sm text-muted-foreground">{t('Choose every right answer')}</p>}
      {q.options!.map((o, i) => {
        const on = picked.includes(o.id);
        const good = reply && !exam && q.correct!.includes(o.id);
        const bad = reply && !exam && on && !good;
        return (
          <label key={o.id} className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border bg-card px-3.5 py-2.5 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring', !reply && 'hover:border-brand/50', on && !good && !bad && 'border-brand bg-brand-soft', good && 'border-good bg-good-soft', bad && 'border-warn bg-warn-soft')}>
            <input type={multiple ? 'checkbox' : 'radio'} name={q.id} checked={on} onChange={() => onChange({ ...draft, picked: multiple ? (on ? picked.filter((x) => x !== o.id) : [...picked, o.id]) : [o.id] })} className="sr-only" />
            <span className={cn('grid size-6 shrink-0 place-items-center border text-xs font-semibold', multiple ? 'rounded-md' : 'rounded-full', on && !good && !bad && 'border-brand bg-primary text-primary-foreground', good && 'border-good bg-good text-white', bad && 'border-warn bg-warn text-black')}>{good ? <CheckIcon className="size-3.5" /> : bad ? <XIcon className="size-3.5" /> : 'ABCDEFGH'[i]}</span>
            <span className="min-w-0 flex-1"><Rich text={o.text} plain />{bad && o.why && <span className="block pt-0.5 text-sm text-warn-text"><Rich text={o.why} plain /></span>}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
export function Why({ q, onAsk }: { q: QuizQuestion; onAsk?: () => void }) {
  const t = useT();
  const answer = rightText(q);
  return (
    <div className="space-y-2 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium">{t('Answer')}: <Rich text={answer} plain /></span> {q.statement && <VerifyBadge value={verifyAnswer(q.statement, answer)} />}</div>
      <p className="text-[15px] whitespace-pre-line"><Rich text={q.explanation} /></p>
      <div className="flex flex-wrap items-start gap-2">{onAsk && <Button size="sm" variant="outline" onClick={onAsk}><MessageCircleQuestionIcon /> {t('Ask the teacher why')}</Button>} <ExplainSinhala si={q.explanationSi} text={q.explanation} /></div>
    </div>
  );
}
function Results({ questions, replies, score, total, askWhy, onNext, again }: { questions: QuizQuestion[]; replies: Record<string, Reply>; score: number; total: number; askWhy: (q: QuizQuestion) => void; onNext?: () => void; again: () => void }) {
  const t = useT();
  const topicName = useTopicName();
  const wrong = questions.filter((q) => !replies[q.id]?.right);
  const [seed] = useState(() => Math.floor(Math.random() * 1e6));
  const topics = useMemo(() => [...new Set(wrong.map((q) => q.topic))].filter((x) => x !== 'other'), [wrong]);
  return (
    <div className="mx-auto w-full max-w-2xl space-y-7 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h2 className="text-sm text-muted-foreground">{t('Your score')}</h2><p className="text-4xl font-semibold tabular-nums">{score}<span className="text-xl text-muted-foreground"> / {total}</span></p></div>
        <div className="flex gap-2"><Button variant="outline" onClick={again}><RotateCcwIcon /> {t('Try again')}</Button>{onNext && <Button onClick={onNext}>{t('Next page')} <ArrowRightIcon className="rtl:rotate-180" /></Button>}</div>
      </div>
      <ol className="divide-y rounded-lg border bg-card">
        {questions.map((q) => {
          const ok = replies[q.id]?.right;
          return (
            <li key={q.id}>
              <details className="group px-4" open={!ok && wrong.length === 1}>
                <summary className="flex min-h-12 cursor-pointer items-center gap-3 py-2.5">{ok ? <CheckIcon className="size-4.5 shrink-0 text-good-text" aria-label={t('Right')} /> : <XIcon className="size-4.5 shrink-0 text-warn-text" aria-label={t('Wrong')} />}<span className="min-w-0 flex-1"><Rich text={q.prompt} plain /></span></summary>
                <div className="pb-4"><Why q={q} onAsk={() => askWhy(q)} /></div>
              </details>
            </li>
          );
        })}
      </ol>
      {topics.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-semibold">{t('One more of each, to fix it now')}</h3>
          {topics.map((topic, i) => <div key={topic} className="space-y-2"><p className="text-sm text-muted-foreground">{topicName(topic)}</p><ProblemCard problem={practice(topic, seed + i)} tool="remediation" source="practice" /></div>)}
        </section>
      )}
    </div>
  );
}
