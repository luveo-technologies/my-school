'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRightIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { Course, Locale, Pace } from '@/types';
import { RosterEditor } from '@/components/app/roster-editor';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useHasAi, useServer } from '@/lib/api';
import { LANGUAGES, useT } from '@/lib/i18n';
import { useVoices } from '@/lib/speech';
import { KokoroPanel } from '@/components/voice/kokoro-panel';
import { useEngine } from '@/lib/voice/kokoro';
import { useLibrary } from '@/stores/library';
import { useSettings, type Job, type Theme } from '@/stores/settings';
import { ModelPicker } from './model-picker';
import { ResearchSettings } from './research';
import { Row } from './row';
import { ServiceCard, SERVICES } from './service-card';
import { WorkKept } from './work-kept';

const PARTS = [['general', 'General'], ['class', 'Class and voices'], ['models', 'AI models'], ['research', 'Research'], ['data', 'Your work']] as const;
const JOBS: [Job, string][] = [['lessons', 'Writing lessons'], ['doctor', 'Finding mistakes'], ['start', 'Start Kit'], ['translate', 'Word problems'], ['chat', 'Class chat'], ['mentor', 'Project mentor']];
function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-32"><h2 id={`${id}-title`} className="mb-2 text-lg font-semibold">{title}</h2>{children}</section>;
}
const Rows = ({ children }: { children: ReactNode }) => <div className="divide-y rounded-2xl border bg-card px-4 sm:px-5">{children}</div>;

export function Settings() {
  const t = useT();
  const s = useSettings();
  const { set } = s;
  const status = useServer((x) => x.status);
  const siteInferway = s.services.text.provider === 'server' && status?.text?.provider === 'inferway';
  const hasVoice = useHasAi('tts');
  const engine = useEngine();
  const voices = useVoices();
  const sinhala = voices.some((v) => v.lang.toLowerCase().startsWith('si'));
  const courses = useLibrary((x) => x.courses);
  const mine = courses;
  const share = async () => {
    let n = 0;
    for (const course of mine) { const r = await fetch('/api/library', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ course }) }).catch(() => null); if (r?.ok) n++; }
    toast[n === mine.length ? 'success' : 'error'](t('{a} of {b} lessons saved to the school database', { a: n, b: mine.length }));
  };
  const fetchAll = async () => {
    const r = await fetch('/api/library').catch(() => null);
    const info = (await r?.json().catch(() => null)) as { courses?: { id: string; updatedAt: number }[]; error?: string } | null;
    if (!info?.courses) return void toast.error(info?.error ?? t('The database did not answer.'));
    let n = 0;
    for (const { id, updatedAt } of info.courses) {
      if ((courses.find((x) => x.id === id)?.updatedAt ?? 0) >= updatedAt) continue;
      const one = (await (await fetch(`/api/library?id=${encodeURIComponent(id)}`)).json().catch(() => null)) as { course?: Course } | null;
      if (one?.course) { await useLibrary.getState().save(one.course); n++; }
    }
    toast.success(t('{n} new lessons from the school database', { n }));
  };
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-10 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[180px_1fr]">
      <aside><h1 className="mb-4 text-2xl font-semibold">{t('Settings')}</h1><nav aria-label={t('Settings')} className="sticky top-20 max-lg:hidden"><ul className="space-y-0.5">{PARTS.map(([id, name]) => <li key={id}><a href={`#${id}`} className="flex h-9 items-center rounded-md px-2.5 text-sm text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">{t(name)}</a></li>)}</ul></nav></aside>
      <div className="min-w-0 space-y-12">
        <Part id="general" title={t('General')}>
          <Rows>
            <Row title={t('Language')} note={LANGUAGES.find((l) => l.id === s.locale)!.note} id="language"><Select value={s.locale} onValueChange={(v) => set({ locale: v as Locale })}><SelectTrigger id="language" className="w-44"><SelectValue /></SelectTrigger><SelectContent>{LANGUAGES.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}</SelectContent></Select></Row>
            <Row title={t('Pace')} note={t('How small the steps are and how much help you get.')}><ToggleGroup type="single" variant="outline" value={s.pace} onValueChange={(v) => v && set({ pace: v as Pace })} aria-label={t('Pace')}>{[['guided', 'Guided'], ['standard', 'Standard'], ['challenge', 'Challenge']].map(([v, n]) => <ToggleGroupItem key={v} value={v} className="px-3">{t(n)}</ToggleGroupItem>)}</ToggleGroup></Row>
            <Row title={t('Colours')}><ToggleGroup type="single" variant="outline" value={s.theme} onValueChange={(v) => v && set({ theme: v as Theme })} aria-label={t('Colours')}>{[['light', 'Light'], ['dark', 'Dark'], ['system', 'Same as device']].map(([v, n]) => <ToggleGroupItem key={v} value={v} className="px-3">{t(n)}</ToggleGroupItem>)}</ToggleGroup></Row>
            <Row title={t('Lite Mode')} note={t('For slow phones: no animation or blur, and pages do not move on by themselves.')} id="lite"><Switch id="lite" checked={s.lite} onCheckedChange={(lite) => set({ lite, ...(lite ? { autoNext: false } : {}) })} /></Row>
            <Row title={t('Exam mode')} note={t('No hints and no calculator. Quiz answers come at the end.')} id="exam"><Switch id="exam" checked={s.examMode} onCheckedChange={(examMode) => set({ examMode })} /></Row>
            <Row title={t('Show a similar worked example first')} id="worked"><Switch id="worked" checked={s.workedFirst} onCheckedChange={(workedFirst) => set({ workedFirst })} /></Row>
          </Rows>
        </Part>
        <Part id="class" title={t('Class and voices')}>
          <Rows>
            <Row title={t('Read aloud')} note={sinhala ? t('This device can speak Sinhala.') : t('This device has no Sinhala voice, so Sinhala lines are shown and not read.')} id="read"><Switch id="read" checked={s.voiceOn} onCheckedChange={(voiceOn) => set({ voiceOn })} /></Row>
            <Row title={t('Voice from')} note={t('The free voice needs no key. AI voices need a key and the internet.')}><ToggleGroup type="single" variant="outline" value={engine} onValueChange={(v) => v && set({ voiceEngine: v as typeof s.voiceEngine, voicePicked: true })} aria-label={t('Voice from')}><ToggleGroupItem value="browser" className="px-3">{t('This device')}</ToggleGroupItem><ToggleGroupItem value="kokoro" className="px-3">{t('Free voice')}</ToggleGroupItem><ToggleGroupItem value="cloud" className="px-3" disabled={!hasVoice}>{t('AI voices')}</ToggleGroupItem></ToggleGroup></Row>
            {engine === 'kokoro' && <div className="py-4"><KokoroPanel /></div>}
          </Rows>
          <div className="mt-3 rounded-2xl border bg-card p-4 sm:p-5"><RosterEditor roles={s.roles} onChange={s.setRole} /></div>
        </Part>
        <Part id="models" title={t('AI models')}>
          <p className="mb-4 text-sm text-muted-foreground">{t('My School works without any key. A key you type here is encrypted in this browser and, when the server has persistent storage, saved there too. The server never returns the key to the browser.')}</p>
          <div className="space-y-3">{SERVICES.map((x) => <ServiceCard key={x.id} service={x} />)}</div>
          <h3 className="mt-8 mb-1 font-medium">{t('A different model for one job')}</h3><p className="mb-3 text-sm text-muted-foreground">{t('For example, a stronger model for lessons and a cheaper one for chat.')}</p>
          {siteInferway ? <p className="rounded-2xl border bg-muted p-4 text-sm" dir="ltr">{status?.text?.model}<br /><span className="font-sans text-muted-foreground">{t('Fixed for this site’s Inferway AI. Your own provider key can still choose a model.')}</span></p> : <div className="grid gap-3 sm:grid-cols-2">{JOBS.map(([id, name]) => <div key={id} className="space-y-1.5"><Label htmlFor={`job-${id}`}>{t(name)}</Label><ModelPicker id={`job-${id}`} label={t(name)} service="text" value={s.jobs[id]} none={t('Same as the text model')} onChange={(model) => set({ jobs: { ...s.jobs, [id]: model } })} /></div>)}</div>}
          {status?.locked && <p className="mt-4 text-sm">{t('This site is locked with a class code.')} <Button variant="link" className="h-auto p-0" onClick={() => useServer.setState({ askCode: true })}>{t('Type the code')}</Button></p>}
        </Part>
        <Part id="research" title={t('Research')}><Rows><ResearchSettings /><Row title={t('Teacher view')} note={t('Charts from the log, by student code only.')}><Button variant="outline" asChild><Link href="/teacher">{t('Open')} <ArrowRightIcon className="rtl:rotate-180" /></Link></Button></Row></Rows></Part>
        <Part id="data" title={t('Your work')}>
          <Rows>
            <WorkKept />
            <Row title={t('Your lessons')} note={mine.length === 1 ? t('1 lesson you made or opened.') : t('{n} lessons you made or opened.', { n: mine.length })}><Button variant="outline" asChild><Link href="/">{t('Open')}</Link></Button></Row>
            {status?.database && <Row title={t('School database')} note={t('Connected. Anyone who can use this site can open lessons you put there.')}><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!mine.length} onClick={() => void share()}>{t('Send mine')}</Button><Button variant="outline" onClick={() => void fetchAll()}>{t('Get all')}</Button></div></Row>}
          </Rows>
        </Part>
      </div>
    </div>
  );
}
