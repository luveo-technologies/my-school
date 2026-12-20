'use client';
import { useRef } from 'react';
import { DownloadIcon, UploadIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useServer } from '@/lib/api';
import { download } from '@/lib/files';
import { useT } from '@/lib/i18n';
import { backup, restore, useSync } from '@/lib/storage/sync';
import { Row } from './row';

/** Says plainly where the student's work is, and gives them a file of all of it. */
export function WorkKept() {
  const t = useT();
  const kind = useServer((s) => s.status?.memory ?? null);
  const { on, savedAt, error } = useSync();
  const picker = useRef<HTMLInputElement>(null);
  const open = async (file?: File) => {
    if (!file) return;
    try { toast.success(t('{n} things opened from your copy', { n: await restore(file) })); } catch (e) { toast.error(t(e instanceof Error ? e.message : 'That is not a My School backup file.')); }
  };
  const where = !on ? t('Only in this browser. If its data is cleared, your work is gone, so save a copy sometimes.') : kind === 'database' ? t('In this browser and in this site’s database. Open the same site in another browser and your work is there.') : t('In this browser and in a folder on the computer that runs My School. Open the same site in another browser and your work is there.');
  return (
    <>
      <Row title={t('Where it is kept')} note={where}>{on && <span role="status" className={error ? 'text-sm text-warn-text' : 'text-sm text-muted-foreground'}>{error ? t('Not saved there yet: {why}', { why: t(error) }) : savedAt ? t('Saved at {time}', { time: new Date(savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }) : t('Saving')}</span>}</Row>
      <Row title={t('A copy of everything')} note={t('One file with your lessons, mistakes, formulas, projects, chats, subjects, books and papers. Open it on any computer.')}>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void backup().then((b) => download(`my-school-${new Date().toISOString().slice(0, 10)}.json`, b))}><DownloadIcon /> {t('Save a copy')}</Button>
          <Button variant="outline" onClick={() => picker.current?.click()}><UploadIcon /> {t('Open a copy')}</Button>
          <input ref={picker} type="file" accept="application/json,.json" hidden onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      </Row>
    </>
  );
}
