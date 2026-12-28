'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessagesSquareIcon, PauseIcon, PenToolIcon, PlayIcon, SendIcon, SparklesIcon, Trash2Icon, VideoIcon, XIcon } from 'lucide-react';
import { cn } from 'cn';
import type { Action, Role, Scene } from '@/types';
import { Websites } from '@/components/app/websites';
import { lookOf, nameOf, RoleAvatar } from '@/components/app/avatar';
import { MicButton } from '@/components/app/mic-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Rich } from '@/components/maths/math-text';
import { SaveFormula } from '@/components/maths/save-formula';
import { Tex } from '@/components/maths/math-text';
import { formulaById } from '@/lib/content/formulas';
import { useSpoken, useT } from '@/lib/i18n';
import { usePlayer } from '@/stores/player';

const SIGN = { WHITEBOARD_DRAW: PenToolIcon, WHITEBOARD_OPEN: PenToolIcon, WHITEBOARD_HIDE: XIcon, WHITEBOARD_REMOVE: Trash2Icon, CONTINUE: PlayIcon, PAUSE: PauseIcon, DISCUSSION: MessagesSquareIcon, ROUNDTABLE_DEBATE: MessagesSquareIcon, INTERACTIVE_UPDATE: SparklesIcon, PLAY_VIDEO: VideoIcon } as const;

/** Everything said on this page. Tap a line to hear it again from there. */
export function Notes({ scene, roles, sources, className }: { scene?: Scene; roles: Role[]; sources?: { title: string; url: string }[]; className?: string }) {
  const t = useT();
  const say = useSpoken();
  const { step, status, jump } = usePlayer();
  const now = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (status === 'playing') now.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [step, status]);
  const formulas = [...new Set((scene?.content?.type === 'slide' ? scene.content.elements : []).flatMap((e) => (e.type === 'formula' && e.formulaId ? [e.formulaId] : [])))].map(formulaById).filter((f) => !!f);
  const line = (a: Action) => {
    if (a.type === 'SPEAK') return <><span className="font-medium">{nameOf(roles, a.role)}</span> <span className="text-muted-foreground"><Rich text={say(a.text, a.si)} plain /></span></>;
    if (a.type === 'DISCUSSION' || a.type === 'ROUNDTABLE_DEBATE') return <><span className="font-medium">{t('Class discussion')}</span> <span className="text-muted-foreground"><Rich text={a.topic} plain /></span></>;
    if (a.type === 'WHITEBOARD_DRAW') return <span className="text-muted-foreground">{t('Drawing on the whiteboard')}</span>;
    if (a.type === 'WHITEBOARD_OPEN') return <span className="text-muted-foreground">{t('Opening the whiteboard')}</span>;
    if (a.type === 'WHITEBOARD_HIDE') return <span className="text-muted-foreground">{t('Whiteboard closed')}</span>;
    if (a.type === 'WHITEBOARD_REMOVE') return <span className="text-muted-foreground">{t('Whiteboard removed')}</span>;
    if (a.type === 'CONTINUE') return <span className="text-muted-foreground">{t('Continuing the lesson')}</span>;
    if (a.type === 'PAUSE') return <span className="text-muted-foreground">{t('A short pause for a question')}</span>;
    if (a.type === 'INTERACTIVE_UPDATE') return <span className="text-muted-foreground">{t('The teacher moves the model')}</span>;
    if (a.type === 'PLAY_VIDEO') return <span className="text-muted-foreground">{t('Video')}</span>;
    return null;
  };
  return (
    <div className={cn('space-y-5 overflow-y-auto scroll-thin p-4', className)}>
      {!!scene?.points.length && <section className="space-y-2"><h3 className="text-sm font-semibold">{t('Main points')}</h3><ul className="list-disc space-y-1.5 ps-5 text-[15px] marker:text-brand">{scene.points.map((p, i) => <li key={i}><Rich text={p} /></li>)}</ul></section>}
      {formulas.length > 0 && <section className="space-y-2"><h3 className="text-sm font-semibold">{t('Formulas on this page')}</h3>{formulas.map((f) => <div key={f.id} className="space-y-2 rounded-lg border p-3"><Tex tex={f.tex} block /><SaveFormula id={f.id} /></div>)}</section>}
      <section className="space-y-1.5">
        <h3 className="text-sm font-semibold">{t('What was said')}</h3>
        {!scene?.actions.length && <p className="text-sm text-muted-foreground">{t('Nothing is said on this page. Work at your own speed.')}</p>}
        <ul className="-mx-2">
          {scene?.actions.map((a, i) => {
            const body = line(a);
            if (!body) return null;
            const Icon = a.type === 'SPEAK' ? null : SIGN[a.type as keyof typeof SIGN];
            const on = i === step && (status === 'playing' || status === 'paused');
            return (
              <li key={a.id}>
                <button ref={on ? now : undefined} type="button" onClick={() => jump(i)} aria-current={on || undefined} className="flex w-full gap-2.5 rounded-md px-2 py-2 text-start text-sm leading-relaxed outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-[current=true]:bg-brand-soft">
                  {Icon ? <Icon className="mt-1 size-4 shrink-0 text-brand" aria-hidden /> : <PlayIcon className={cn('mt-1 size-4 shrink-0', on ? 'fill-current text-brand' : 'text-muted-foreground/60')} aria-hidden />}
                  <span className="bidi min-w-0">{body}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <Websites list={sources} />
    </div>
  );
}
export function ClassChat({ roles, onAsk, className }: { roles: Role[]; onAsk: (text: string) => void; className?: string }) {
  const t = useT();
  const { messages, asking, searching } = usePlayer();
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [messages]);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || asking) return;
    onAsk(text.trim());
    setText('');
  };
  const ideas = [t('Why does this work?'), t('Show me an example'), t('What mistakes do people make here?'), 'සිංහලෙන් කියන්න'];
  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div className="flex-1 space-y-4 overflow-y-auto scroll-thin p-4" aria-live="polite">
        {!messages.length && (
          <div className="space-y-2.5"><p className="text-sm text-muted-foreground">{t('Ask about this page. The lesson waits for you.')}</p><div className="flex flex-wrap gap-2">{ideas.map((i) => <Button key={i} variant="outline" size="sm" onClick={() => onAsk(i)}>{i}</Button>)}</div></div>
        )}
        {messages.map((m) =>
          m.role === 'student' ? <p key={m.id} className="ms-auto w-fit max-w-[85%] rounded-2xl rounded-ee-sm bg-primary px-3.5 py-2 text-[15px] text-primary-foreground"><Rich text={m.text} plain /></p> : (
            <div key={m.id} className="grid grid-cols-[auto_1fr] gap-2.5"><RoleAvatar look={lookOf(roles, m.role)} className="size-8" /><div className="min-w-0"><p className="text-xs font-medium text-muted-foreground">{nameOf(roles, m.role)}</p><div className="text-[15px] leading-relaxed">{m.text ? <Rich text={m.text} /> : <Spinner />}</div><Websites list={m.sources} name="From these websites" /></div></div>
          ),
        )}
        {searching && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner className="size-4" /> {t('Searching the web')}</p>}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="flex gap-1.5 border-t p-3">
        <Input value={text} onChange={(e) => setText(e.target.value)} aria-label={t('Your question')} maxLength={1500} />
        <MicButton onText={(v) => setText((s) => (s ? `${s} ${v}` : v))} />
        <MicButton browserOnly onText={(v) => setText((s) => (s ? `${s} ${v}` : v))} />
        <Button type="submit" size="icon" disabled={!text.trim() || asking} aria-label={t('Send')}><SendIcon className="rtl:rotate-180" /></Button>
      </form>
    </div>
  );
}
