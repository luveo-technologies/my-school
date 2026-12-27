'use client';
import { useEffect, useRef, useState } from 'react';
import { SendHorizontalIcon, SparklesIcon } from 'lucide-react';
import { cn } from 'cn';
import { MicButton } from '@/components/app/mic-button';
import { Websites } from '@/components/app/websites';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/lib/i18n';
import { useRun } from '@/stores/run';

/** A small chat that changes the plan, or adds pages to a lesson that is already made. */
export function PlanChat({ made, disabled, className }: { made?: boolean; disabled?: boolean; className?: string }) {
  const t = useT();
  const { run, talk, talking, searching } = useRun();
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const chat = run?.chat ?? [];
  useEffect(() => { end.current?.scrollTo({ top: end.current.scrollHeight, behavior: 'smooth' }); }, [chat.length, talking]);
  const send = (words: string) => { if (!words.trim() || talking || disabled) return; setText(''); void talk(words.trim()); };
  const ideas = made ? ['One more example', 'Another game', 'One more quiz'] : ['Add one more example', 'Add a game', 'Make it easier'];
  return (
    <section className={cn('flex flex-col gap-3 rounded-3xl border bg-card p-4', className)} aria-label={t('Ask for more pages')}>
      <div className="flex items-center gap-2.5"><span className="grid size-9 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand"><SparklesIcon className="size-4.5" /></span><div><h2 className="font-bold">{t('Is something missing?')}</h2><p className="text-sm text-muted-foreground">{made ? t('Ask, and the app adds it to the lesson.') : t('Ask, and the plan changes at once.')}</p></div></div>
      {chat.length > 0 && (
        <div ref={end} className="max-h-56 space-y-2 overflow-y-auto scroll-thin" role="log" aria-live="polite">
          {chat.map((m, i) => m.role === 'student' ? <p key={i} className="ms-auto w-fit max-w-[88%] rounded-2xl rounded-ee-md bg-primary px-3.5 py-2 text-sm leading-relaxed text-primary-foreground">{m.text}</p> : <div key={i} className="w-fit max-w-[88%] rounded-2xl rounded-es-md bg-muted px-3.5 py-2 text-sm leading-relaxed"><p>{t(m.text)}</p><Websites list={m.sources} name="From these websites" /></div>)}
          {talking && <p className="flex w-fit items-center gap-2 rounded-2xl rounded-es-md bg-muted px-3.5 py-2 text-sm text-muted-foreground"><Spinner className="size-3.5" /> {searching ? t('Searching the web') : t('Changing the plan')}</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">{ideas.map((i) => <Button key={i} size="sm" variant="outline" className="rounded-full" disabled={talking || disabled} onClick={() => send(t(i))}>{t(i)}</Button>)}</div>
      <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <Input value={text} onChange={(e) => setText(e.target.value)} disabled={disabled} maxLength={1000} placeholder={t('For example: add a page about the roots')} aria-label={t('What is missing?')} className="h-11 flex-1 rounded-full px-4" />
        <MicButton onText={(v) => setText((s) => (s ? `${s} ${v}` : v))} />
        <Button type="submit" size="icon" className="size-11 shrink-0 rounded-full" disabled={!text.trim() || talking || disabled} aria-label={t('Send')}><SendHorizontalIcon className="rtl:rotate-180" /></Button>
      </form>
    </section>
  );
}
