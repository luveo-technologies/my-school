'use client';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2Icon, FlagIcon, LightbulbIcon, RotateCcwIcon, WandSparklesIcon } from 'lucide-react';
import { cn } from 'cn';
import type { InteractiveContent, QuizQuestion, TopicId } from '@/types';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Rich } from '@/components/maths/math-text';
import { useDark } from '@/lib/hooks';
import { useT } from '@/lib/i18n';
import { toneOf, toneVar } from '@/lib/tone';
import { log } from '@/lib/research';
import { useLearning } from '@/stores/learning';

/** A question a game says was answered wrong. The game may be made by AI, so nothing in it is trusted. */
function missedIn(data: unknown): Omit<QuizQuestion, 'topic'> | null {
  const { type, question, answer, choices } = data as { type?: string; question?: unknown; answer?: unknown; choices?: unknown };
  if (type !== 'missed' || typeof question !== 'string' || typeof answer !== 'string' || !Array.isArray(choices)) return null;
  const list = [...new Set([answer, ...choices.filter((c): c is string => typeof c === 'string')].map((c) => c.trim()))].filter((c) => c && c.length < 400).slice(0, 5);
  const prompt = question.trim();
  if (prompt.length < 4 || prompt.length > 600 || list.length < 2 || list[0] !== answer.trim()) return null;
  // In alphabetical order, so the right one is not always first.
  const options = [...list].sort((a, b) => a.localeCompare(b)).map((text, i) => ({ id: 'abcde'[i], text }));
  return { id: `m-${prompt.length}`, kind: 'single', prompt, options, correct: [options.find((o) => o.text === list[0])!.id], explanation: list[0], hints: ['Read the question again slowly. Which word in it matters most?', 'Cross out the choices you know are wrong.', `It is not “${list[1]}”.`, `It is “${list[0]}”.`], points: 1 };
}
interface Props { content: InteractiveContent; topic: TopicId; lesson?: { id: string; title: string }; push?: { state: Record<string, number | string | boolean>; at: number } | null; onChange?: () => void; className?: string }
/** The simulation runs in a sealed frame: no access to this page, its storage or the internet. */
export function InteractiveView({ content, topic, lesson, push, onChange, className }: Props) {
  const t = useT();
  const dark = useDark();
  const frame = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState('');
  const [run, setRun] = useState(0);
  const [solved, setSolved] = useState(false);
  const [tip, setTip] = useState(false);
  useEffect(() => {
    let alive = true;
    void import('@/lib/content/interactives').then((m) => alive && setHtml(m.interactiveHtml(content.kind, dark, content.html)));
    return () => { alive = false; };
  }, [content.kind, content.html, dark]);
  const missed = useRef(new Set<string>());
  const lessonId = lesson?.id;
  const lessonTitle = lesson?.title;
  useEffect(() => {
    const hear = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || (e.data as { source?: string } | null)?.source !== 'my-school') return;
      if ((e.data as { type?: string }).type === 'solved') {
        setSolved(true);
        log({ tool: 'simulation', action: 'solved', topic });
      }
      const m = missedIn(e.data);
      if (m && missed.current.size < 12 && !missed.current.has(m.prompt)) {
        missed.current.add(m.prompt);
        void useLearning.getState().addMistake({ topic, errorType: 'other', question: m.prompt, source: 'game', item: { ...m, topic }, lessonId, lesson: lessonTitle });
      }
    };
    addEventListener('message', hear);
    return () => removeEventListener('message', hear);
  }, [topic, lessonId, lessonTitle]);
  useEffect(() => {
    if (push) frame.current?.contentWindow?.postMessage({ type: 'set', state: push.state }, '*');
  }, [push]);
  return (
    <div className={cn('flex flex-col bg-paper', className)}>
      <div style={toneVar(toneOf(content))} className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 text-[15px]', solved ? 'bg-good-soft' : 'on-cover')} aria-live="polite">
        {solved ? <CheckCircle2Icon className="size-4.5 shrink-0 text-good-text" /> : <FlagIcon className="size-4.5 shrink-0 text-brand" />}
        <p className="min-w-0 flex-1 basis-56"><span className="font-semibold">{solved ? t('Solved.') : t('Challenge')}</span> <Rich text={content.challenge} plain /></p>
        <div className="flex gap-1">
          {onChange && <Button variant="ghost" size="sm" onClick={onChange}><WandSparklesIcon /> {t('Change it')}</Button>}
          <Button variant="ghost" size="sm" onClick={() => setTip(!tip)} aria-expanded={tip}><LightbulbIcon /> {t('Tip')}</Button>
          <Button variant="ghost" size="icon-sm" aria-label={t('Start again')} onClick={() => { setRun(run + 1); setSolved(false); }}><RotateCcwIcon /></Button>
        </div>
        {tip && <p className="w-full text-muted-foreground"><Rich text={content.tip} plain /></p>}
      </div>
      {html ? <iframe key={`${run}-${dark}`} ref={frame} srcDoc={html} sandbox="allow-scripts" title={content.challenge} className="min-h-0 w-full flex-1 border-0 max-md:min-h-[430px]" /> : <div className="grid flex-1 place-items-center"><Spinner /></div>}
    </div>
  );
}
