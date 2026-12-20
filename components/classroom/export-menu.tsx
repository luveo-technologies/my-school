'use client';
import { useState } from 'react';
import { ArchiveIcon, DownloadIcon, FileJsonIcon, FileTextIcon, GlobeIcon, PresentationIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { Course } from '@/types';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/lib/i18n';

const KINDS = [
  { id: 'exportOffline', icon: GlobeIcon, name: 'Web page', note: 'Plays without the internet' },
  { id: 'exportJson', icon: FileJsonIcon, name: 'My School file', note: 'Open it here again, or share it' },
  { id: 'exportPptx', icon: PresentationIcon, name: 'PowerPoint', note: 'With the script in the notes' },
  { id: 'exportMarkdown', icon: FileTextIcon, name: 'Script and notes', note: 'Plain text' },
  { id: 'exportZip', icon: ArchiveIcon, name: 'Everything', note: 'All of these in one ZIP' },
] as const;
export function ExportMenu({ course }: { course: Course }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const waiting = course.scenes.some((s) => s.status === 'pending');
  const run = async (id: (typeof KINDS)[number]['id']) => {
    setBusy(true);
    try {
      const m = await import('@/lib/export');
      await m[id](course);
    } catch (e) {
      toast.error(e instanceof Error ? t(e.message) : t('The file could not be made.'));
    }
    setBusy(false);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="sm" disabled={busy || waiting} title={waiting ? t('Wait until every page is ready') : undefined} aria-label={t('Download')}>{busy ? <Spinner /> : <DownloadIcon />} <span className="max-lg:sr-only">{t('Download')}</span></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {KINDS.map((k) => <DropdownMenuItem key={k.id} onSelect={() => void run(k.id)} className="items-start gap-2.5 py-2"><k.icon className="mt-0.5" /><span className="grid"><span className="font-medium">{t(k.name)}</span><span className="text-xs text-muted-foreground">{t(k.note)}</span></span></DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
