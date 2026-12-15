'use client';
import { useEffect } from 'react';
import { DownloadIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';
import { useServer } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { canKokoro, DOWNLOAD_MB, hasKokoro, keepKokoro, removeKokoro, sound, useKokoro } from '@/lib/voice/kokoro';
import { BEST } from '@/lib/voice/voices';

/** Says where the free voice comes from, gets it for this device, and says honestly how fast this device is. */
export function KokoroPanel() {
  const t = useT();
  const { state, part, why, pace, temporary } = useKokoro();
  const status = useServer((s) => s.status);
  const server = !!status?.voice;
  useEffect(() => { void hasKokoro(); }, []);
  // The first sentence shows how fast this device can speak.
  const get = () => { void keepKokoro().then(() => (server ? undefined : sound('Hello. This is the voice that will read your lessons.', BEST))).catch(() => {}); };
  const quick = pace !== null && pace <= 1;
  if (state === 'unknown') return null;
  const percent = t('Getting the voice: {n}%', { n: Math.round(part * 100) });
  return (
    <div className="space-y-3 rounded-2xl bg-brand-soft p-4 text-sm">
      {server && <div className="space-y-1"><p className="font-medium">{t('The free voice is ready.')}</p><p>{t('My School makes the speech on its own server, so there is nothing to download.')}</p></div>}
      {state === 'loading' && part < 1 ? (
        <div className="space-y-2" role="status"><p className="font-medium">{percent}</p><Progress value={part * 100} aria-label={percent} /></div>
      ) : state === 'loading' ? <p role="status" className="flex items-center gap-2 font-medium"><Spinner /> {t('Starting the voice')}</p>
      : state === 'none' || state === 'broken' ? (
        <>
          {state === 'broken' && <p role="alert" className="font-medium text-warn-text">{t(why)}</p>}
          {!canKokoro() ? !server && <p>{t('This browser cannot run the free voice. Try a newer browser.')}</p>
          : server ? <><p>{t('To hear it without internet too, keep it on this device. That is a download of about {n} MB.', { n: DOWNLOAD_MB })}</p><Button variant="outline" size="sm" onClick={get}><DownloadIcon /> {state === 'broken' ? t('Try again') : t('Keep it on this device')}</Button></>
          : <><p>{t('This is a free voice that works on your own device. You download it once, about {n} MB, so use Wi-Fi if you can. After that it needs no internet and has no limit.', { n: DOWNLOAD_MB })}</p><Button onClick={get}><DownloadIcon /> {state === 'broken' ? t('Try again') : t('Download the voice')}</Button></>}
        </>
      ) : (
        <>
          <p className={server ? '' : 'font-medium'}>{server ? t('It is on this device too, for when there is no internet.') : t('The free voice is on this device.')}</p>
          {temporary && <p>{t('This browser had no space to keep it, so it has to be downloaded again next time.')}</p>}
          {pace !== null && !server && <p>{quick ? t('Your device is fast enough: lessons play without waiting.') : t('Your device needs about {n} seconds to make 1 second of speech, so a lesson waits before some lines the first time. Lines you heard before start at once.', { n: Math.max(1.5, Math.round(pace * 2) / 2) })}</p>}
          <Button variant="outline" size="sm" onClick={() => void removeKokoro()}><Trash2Icon /> {t('Remove it from this device')}</Button>
        </>
      )}
    </div>
  );
}
