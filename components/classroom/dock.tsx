'use client';
import { useRef, useState, type FormEvent } from 'react';
import { HandIcon, SendIcon, XIcon } from 'lucide-react';
import { cn } from 'cn';
import type { Role } from '@/types';
import { nameOf, lookOf, RoleAvatar } from '@/components/app/avatar';
import { MicButton } from '@/components/app/mic-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Rich } from '@/components/maths/math-text';
import { useT } from '@/lib/i18n';
import { useKokoro } from '@/lib/voice/kokoro';
import { usePlayer } from '@/stores/player';
import { useSettings } from '@/stores/settings';

/** Bars that move while someone is speaking. */
export function VoiceBars({ on }: { on: boolean }) {
  return (
    <span className="flex h-4 items-center gap-[3px]" aria-hidden>
      {[0, 1, 2, 3].map((i) => <span key={i} className="h-full w-[3px] origin-center rounded-full bg-brand" style={on ? { animation: `bar .9s ease-in-out ${i * 0.13}s infinite` } : { transform: 'scaleY(.2)' }} />)}
    </span>
  );
}
/** What is being said now, who is in class, and the way to put your hand up. */
export function Dock({ roles, open, setOpen, onAsk, className }: { roles: Role[]; open: boolean; setOpen: (v: boolean) => void; onAsk: (text: string) => void; className?: string }) {
  const t = useT();
  const { caption, talking, asking, debate, status } = usePlayer();
  const locale = useSettings((s) => s.locale);
  const making = useKokoro((s) => s.waiting);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const speaker = caption ? caption.role : 'teacher';
  const send = (e?: FormEvent) => {
    e?.preventDefault();
    if (!text.trim() || asking) return;
    onAsk(text.trim());
    setText('');
  };
  const line = caption ? (locale === 'si' && caption.si ? caption.si : caption.text) : '';
  return (
    <section aria-label={t('Class')} className={cn('border-t bg-card', className)}>
      {debate && (
        <div className="flex items-center gap-2 border-b bg-warn-soft px-4 py-1.5 text-sm text-warn-text"><span className="font-medium">{t('Class discussion')}</span> <span className="truncate"><Rich text={debate.topic} plain /></span></div>
      )}
      <div className="grid grid-cols-[auto_1fr_auto] items-start gap-3 px-4 py-3">
        <RoleAvatar look={lookOf(roles, speaker)} talking={talking === speaker} className="size-11" />
        <div className="min-h-[6.4rem] max-md:min-h-[4.6rem] [@media(max-height:760px)]:min-h-[4rem] min-w-0">
          <p className="flex items-center gap-2.5 text-sm font-medium">{nameOf(roles, speaker, t('You'))} {making ? <span role="status" className="flex items-center gap-1.5 font-normal text-muted-foreground"><Spinner className="size-3.5" /> {t('Making the voice')}</span> : <VoiceBars on={!!talking} />}</p>
          <p className="mt-1.5 max-h-32 w-fit max-w-3xl overflow-y-auto scroll-thin rounded-2xl rounded-ss-sm bg-brand-soft px-3.5 py-2 text-[15px] leading-relaxed" lang={locale === 'si' && caption?.si ? 'si' : undefined}>
            {line ? <Rich text={line} plain /> : asking ? <Spinner /> : <span className="text-foreground/80">{status === 'ended' ? t('That is the end of this page.') : t('Press play when you are ready.')}</span>}
          </p>
          {locale === 'mixed' && caption?.si && <SinhalaLine key={caption.si} text={caption.si} />}
        </div>
        <div className="flex flex-col items-end gap-2 [@media(min-width:768px)_and_(max-height:760px)]:flex-row [@media(min-width:768px)_and_(max-height:760px)]:items-center [@media(min-width:768px)_and_(max-height:760px)]:gap-4">
          <div className="flex -space-x-2 max-sm:hidden rtl:space-x-reverse" aria-label={t('Classmates')}>
            {roles.filter((r) => r.id !== speaker).slice(0, 5).map((r) => <span key={r.id} title={r.name} className="rounded-full ring-2 ring-card"><RoleAvatar look={r.avatar} talking={talking === r.id} className="size-8" /></span>)}
          </div>
          <Button size="sm" className="max-md:min-w-11" variant={open ? 'secondary' : 'outline'} aria-expanded={open} onClick={() => { setOpen(!open); if (!open) setTimeout(() => input.current?.focus(), 30); }}>
            {open ? <XIcon /> : <HandIcon />} <span className="max-sm:sr-only">{open ? t('Close') : t('Raise hand')}</span>
          </Button>
        </div>
      </div>
      {open && (
        <form onSubmit={send} className="flex items-center gap-1.5 px-4 pb-3 animate-in fade-in slide-in-from-bottom-1">
          <Input ref={input} value={text} onChange={(e) => setText(e.target.value)} aria-label={t('Your question')} maxLength={1500} />
          <MicButton onText={(v) => setText((s) => (s ? `${s} ${v}` : v))} />
          <Button type="submit" size="icon" disabled={!text.trim() || asking} aria-label={t('Send')}>{asking ? <Spinner /> : <SendIcon className="rtl:rotate-180" />}</Button>
        </form>
      )}
    </section>
  );
}
function SinhalaLine({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return open ? <p lang="si" className="mt-1 border-s-2 border-brand/40 ps-3 text-[15px]"><Rich text={text} plain /></p> : <button type="button" lang="si" onClick={() => setOpen(true)} className="rounded-sm py-1 text-sm text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11">සිංහලෙන්</button>;
}
