'use client';
import { useRef, useState } from 'react';
import { MicIcon, SquareIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { aiFor, useHasAi } from '@/lib/api';
import { useMounted } from '@/lib/hooks';
import { useT } from '@/lib/i18n';
import { useSettings } from '@/stores/settings';

interface Recogniser { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null }
type Maker = new () => Recogniser;
const maker = () => { const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker }; return w.SpeechRecognition ?? w.webkitSpeechRecognition; };

/** Voice typing. Uses the AI model when one is set, otherwise the browser's own. Hidden when neither can work. */
export function MicButton({ onText, size = 'icon', className, browserOnly = false }: { onText: (text: string) => void; size?: 'icon' | 'icon-sm'; className?: string; browserOnly?: boolean }) {
  const t = useT();
  const mounted = useMounted();
  const cloud = useHasAi('stt');
  const locale = useSettings((s) => s.locale);
  const [state, setState] = useState<'idle' | 'on' | 'busy'>('idle');
  const stop = useRef<() => void>(() => {});
  if (!mounted || (browserOnly ? !maker() : !cloud && !maker())) return null;
  const record = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream);
    const parts: Blob[] = [];
    rec.ondataavailable = (e) => parts.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((x) => x.stop());
      setState('busy');
      const form = new FormData();
      form.set('audio', new File(parts, 'speech.webm', { type: rec.mimeType }));
      const { ai } = await aiFor('stt');
      if (ai) form.set('ai', JSON.stringify(ai));
      const r = await fetch('/api/transcribe', { method: 'POST', body: form }).catch(() => null);
      const info = (await r?.json().catch(() => null)) as { text?: string; error?: string } | null;
      if (info?.text) onText(info.text);
      else toast.error(info?.error ?? t('Voice typing did not work. Please type instead.'));
      setState('idle');
    };
    rec.start();
    const limit = setTimeout(() => rec.state === 'recording' && rec.stop(), 60_000);
    stop.current = () => { clearTimeout(limit); if (rec.state === 'recording') rec.stop(); };
    setState('on');
  };
  const listen = () => {
    const rec = new (maker()!)();
    rec.lang = locale === 'si' ? 'si-LK' : locale === 'ta' ? 'ta-LK' : locale === 'ar' ? 'ar' : 'en-GB';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => onText(Array.from(e.results).map((x) => x[0].transcript).join(' '));
    rec.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') toast.error(t('Voice typing did not work. Please type instead.')); };
    rec.onend = () => setState('idle');
    rec.start();
    stop.current = () => rec.stop();
    setState('on');
  };
  const press = async () => {
    if (state === 'on') return stop.current();
    try {
      if (cloud && !browserOnly) await record();
      else listen();
    } catch {
      toast.error(t('The microphone is blocked. Allow it in your browser, or type instead.'));
      setState('idle');
    }
  };
  return (
    <Button type="button" variant={state === 'on' ? 'default' : 'ghost'} size={size} className={className} onClick={() => void press()} disabled={state === 'busy'} title={browserOnly ? t('Browser voice typing') : undefined} aria-label={state === 'on' ? t('Stop recording') : t('Speak')} aria-pressed={state === 'on'}>
      {state === 'busy' ? <Spinner /> : state === 'on' ? <SquareIcon /> : <MicIcon />}
    </Button>
  );
}
