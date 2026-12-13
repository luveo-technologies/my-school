'use client';
import { useState } from 'react';
import { EyeIcon, PaperclipIcon, Trash2Icon } from 'lucide-react';
import { toast } from 'sonner';
import type { Material } from '@/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/lib/i18n';
import { db } from '@/lib/storage/db';
import { useLibrary } from '@/stores/library';
import { useStudy, type Ref } from '@/stores/study';

interface Props { open: boolean; onClose: () => void; chosen: Ref[]; onToggle: (r: Ref) => void; onRead: (f: Material) => void; onAdd: () => void; reading: boolean }
/** Every lesson and file, to choose what the chat is about. Files are also read and deleted here. */
export function Picker({ open, onClose, chosen, onToggle, onRead, onAdd, reading }: Props) {
  const t = useT();
  const courses = useLibrary((s) => s.courses);
  const { files, removeFile } = useStudy();
  const [find, setFind] = useState('');
  const lessons = courses.filter((c) => c.scenes.length > 2);
  const fits = (name: string) => name.toLowerCase().includes(find.trim().toLowerCase());
  const drop = async (file: Material) => {
    await removeFile(file.id);
    toast(t('“{title}” deleted', { title: file.name }), { action: { label: t('Undo'), onClick: () => void db.materials.put(file).then(() => useStudy.setState((s) => ({ files: [file, ...s.files] }))) } });
  };
  const row = (r: Ref, file?: Material) => (
    <li key={r.id} className="flex items-center rounded-lg hover:bg-accent">
      <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-2.5 text-[15px]"><Checkbox checked={chosen.some((c) => c.id === r.id)} onCheckedChange={() => onToggle(r)} /><span className="truncate">{r.name}</span></label>
      {file && <><Button variant="ghost" size="icon-sm" onClick={() => onRead(file)} aria-label={t('Read {name}', { name: r.name })}><EyeIcon /></Button><Button variant="ghost" size="icon-sm" onClick={() => void drop(file)} aria-label={t('Delete {name}', { name: r.name })}><Trash2Icon /></Button></>}
    </li>
  );
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-lg">
        <DialogHeader><DialogTitle>{t('What do you want to study?')}</DialogTitle><DialogDescription>{t('The chat reads what you tick, and answers from it.')}</DialogDescription></DialogHeader>
        {lessons.length + files.length > 8 && <Input value={find} onChange={(e) => setFind(e.target.value)} aria-label={t('Search')} type="search" />}
        <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto scroll-thin px-1">
          {lessons.length > 0 && <section><h3 className="px-2.5 pb-1 text-sm font-medium text-muted-foreground">{t('Lessons')}</h3><ul>{lessons.filter((c) => fits(c.title)).map((c) => row({ id: c.id, name: c.title }))}</ul></section>}
          {files.length > 0 && <section><h3 className="px-2.5 pb-1 text-sm font-medium text-muted-foreground">{t('Your files')}</h3><ul>{files.filter((f) => fits(f.name)).map((f) => row({ id: f.id, name: f.name }, f))}</ul></section>}
        </div>
        <DialogFooter><Button variant="outline" onClick={onAdd} disabled={reading}>{reading ? <Spinner /> : <PaperclipIcon />} {t('Add files')}</Button><Button onClick={onClose}>{t('Done')}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
export function FileView({ file, onClose }: { file: Material | null; onClose: () => void }) {
  const t = useT();
  return (
    <Dialog open={!!file} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="flex max-h-[88dvh] flex-col sm:max-w-2xl">
        <DialogHeader><DialogTitle className="truncate pe-6">{file?.name}</DialogTitle><DialogDescription className="sr-only">{t('What is in this file')}</DialogDescription></DialogHeader>
        <div tabIndex={0} className="min-h-0 flex-1 overflow-y-auto scroll-thin outline-none">
          {file?.dataUrl && <img src={file.dataUrl} alt={file.name} className="mx-auto max-w-full rounded-lg border" />}
          {file?.text && <p className="mt-4 text-[15px] leading-relaxed whitespace-pre-wrap first:mt-0">{file.text}</p>}
          {file && !file.text && !file.dataUrl && <p className="text-muted-foreground">{t('No text was found in this file.')}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
