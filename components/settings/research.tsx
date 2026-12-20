'use client';
import { useState } from 'react';
import { DownloadIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { TutorTier } from '@/types';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { download } from '@/lib/files';
import { useT } from '@/lib/i18n';
import { blindPack, CODE, deleteStudent, eventsToCsv } from '@/lib/research';
import { db } from '@/lib/storage/db';
import { useLearning } from '@/stores/learning';
import { useSettings } from '@/stores/settings';
import { useUi } from '@/stores/ui';
import { Row } from './row';

const TIERS: Record<TutorTier, [string, string]> = { T0: ['Plain', 'The tutor knows nothing extra.'], T1: ['Syllabus', 'The tutor knows the Grade 9 syllabus and common mistakes.'], T2: ['Profile', 'The tutor also knows this student’s weak topics.'] };
export function ResearchSettings() {
  const t = useT();
  const { research, setResearch } = useSettings();
  const [code, setCode] = useState('');
  const [ask, setAsk] = useState(false);
  const day = () => new Date().toISOString().slice(0, 10);
  const csv = async () => { const rows = await db.events.orderBy('at').toArray(); if (!rows.length) return void toast.info(t('Nothing has been recorded yet.')); download(`my-school-events-${day()}.csv`, `\uFEFF${eventsToCsv(rows)}`, 'text/csv'); };
  const pack = async () => { const rows = await db.outputs.toArray(); if (!rows.length) return void toast.info(t('Nothing has been recorded yet.')); const { pack: p, key } = blindPack(rows); download(`rating-pack-${day()}.json`, JSON.stringify(p, null, 2), 'application/json'); setTimeout(() => download(`rating-key-${day()}-KEEP-SECRET.json`, JSON.stringify(key, null, 2), 'application/json'), 400); };
  const wipe = async () => { const n = await deleteStudent(code); await useLearning.getState().load(); if (research.code === code) setResearch({ on: false, code: '', consentAt: null }); toast.success(t('{n} records deleted for {code}', { n, code })); setCode(''); };
  return (
    <>
      <Row title={t('Research Mode')} note={research.on ? t('Recording for {code}.', { code: research.code }) : t('Off. A student has to agree and type a code before anything is recorded.')}><Button variant="outline" onClick={() => useUi.setState({ research: true })}>{research.on ? t('Stop recording') : t('Set up')}</Button></Row>
      <Row title={t('Tutor type')} note={`${t(TIERS[research.tier][1])} ${t('It is written in the log and never shown to the student.')}`} id="tier"><Select value={research.tier} onValueChange={(v) => setResearch({ tier: v as TutorTier })}><SelectTrigger id="tier" className="w-44"><SelectValue /></SelectTrigger><SelectContent>{(Object.keys(TIERS) as TutorTier[]).map((k) => <SelectItem key={k} value={k}>{k} · {t(TIERS[k][0])}</SelectItem>)}</SelectContent></Select></Row>
      <Row title={t('Keep what the student types')} note={t('Off unless the student says yes.')} id="share"><Switch id="share" checked={research.shareText} onCheckedChange={(shareText) => setResearch({ shareText })} /></Row>
      <Row title={t('Download the log')} note={t('One line for each action, for a spreadsheet.')}><Button variant="outline" onClick={() => void csv()}><DownloadIcon /> CSV</Button></Row>
      <Row title={t('Blind rating pack')} note={t('Two files: tutor answers in random order for teachers to rate, and a separate key. Do not send the key with the pack.')}><Button variant="outline" onClick={() => void pack()}><DownloadIcon /> JSON</Button></Row>
      <Row title={t('Delete my data')} note={t('Removes every record for one student code from this device.')} id="wipe"><div className="flex gap-2"><Input id="wipe" value={code} maxLength={3} onChange={(e) => setCode(e.target.value.toUpperCase().trim())} className="w-20 font-mono" /><Button variant="destructive" disabled={!CODE.test(code)} onClick={() => setAsk(true)}>{t('Delete')}</Button></div></Row>
      <AlertDialog open={ask} onOpenChange={setAsk}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t('Delete everything for {code}?', { code })}</AlertDialogTitle><AlertDialogDescription>{t('The log, tutor answers and mistakes for this code are removed from this device. This cannot be undone.')}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t('Keep it')}</AlertDialogCancel><AlertDialogAction onClick={() => void wipe()}>{t('Delete')}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </>
  );
}
