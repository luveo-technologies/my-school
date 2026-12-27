'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type DragEvent } from 'react';
import { ArrowRightIcon, CpuIcon, FileTextIcon, GaugeIcon, ImageIcon, PaperclipIcon, UsersIcon, XIcon } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from 'cn';
import type { Material, Pace } from '@/types';
import { RoleAvatar } from '@/components/app/avatar';
import { MicButton } from '@/components/app/mic-button';
import { RosterEditor } from '@/components/app/roster-editor';
import { LanguageMenu } from '@/components/app/top-controls';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useHasAi, useServer } from '@/lib/api';
import { DEFAULT_MODEL } from '@/lib/config';
import { ACCEPT, readMaterial } from '@/lib/files';
import { useT } from '@/lib/i18n';
import { db } from '@/lib/storage/db';
import { newRun } from '@/stores/run';
import { useSettings } from '@/stores/settings';

const PACES: { id: Pace; name: string; note: string }[] = [
  { id: 'guided', name: 'Guided', note: 'Small steps, simple words, more examples' },
  { id: 'standard', name: 'Standard', note: 'Normal class speed' },
  { id: 'challenge', name: 'Challenge', note: 'Fewer hints and harder questions' },
];
export function PromptBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useT();
  const router = useRouter();
  const { nickname, pace, roles, jobs, services, set, setRole } = useSettings();
  const server = useServer((s) => s.status);
  const hasAi = useHasAi();
  const [files, setFiles] = useState<Material[]>([]);
  const [reading, setReading] = useState(0);
  const [interactive, setInteractive] = useState(true);
  const [cast, setCast] = useState(false);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const siteInferway = services.text.provider === 'server' && server?.text?.provider === 'inferway';
  const model = siteInferway ? server?.text?.model ?? '' : jobs.lessons || services.text.model || server?.text?.model || DEFAULT_MODEL;

  const add = async (list: FileList | null) => {
    const all = Array.from(list ?? []).slice(0, 8);
    setReading((n) => n + all.length);
    for (const f of all) {
      try {
        const m = await readMaterial(f);
        await db.materials.put(m);
        setFiles((s) => [...s, m]);
      } catch (e) { toast.error(e instanceof Error ? t(e.message) : t('That file could not be opened.')); }
      setReading((n) => n - 1);
    }
  };
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); };
  const start = async () => {
    const prompt = value.trim() || (files.length ? `Teach me what is in ${files.map((f) => f.name).join(', ')}` : '');
    if (!prompt) return box.current?.focus();
    setBusy(true);
    const id = await newRun({ prompt, interactive, materialIds: files.map((f) => f.id) });
    router.push(`/generation-preview?run=${id}`);
  };
  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} className={cn('relative rounded-[20px] bg-card ring-sun transition-shadow focus-within:ring-[3px]', over && 'bg-brand-soft ring-[3px]')}>
      {/* The class looks over the edge of the box. */}
      <button type="button" onClick={() => setCast(true)} aria-label={t('Class')} title={t('Class')} className="absolute end-5 bottom-full flex items-end gap-1 rounded-t-xl outline-none focus-visible:ring-[3px] focus-visible:ring-sun max-sm:hidden">
        {roles.slice(0, 5).map((r) => <RoleAvatar key={r.id} look={r.avatar} className="size-9 rounded-t-full rounded-b-none first:size-12" />)}
      </button>
      <div className="flex items-center gap-1 px-3 pt-2.5">
        <Popover>
          <PopoverTrigger asChild><Button variant="ghost" size="sm" className="px-1.5"><RoleAvatar look="student" className="size-6" /> <span className="max-w-32 truncate">{nickname || t('Your name')}</span></Button></PopoverTrigger>
          <PopoverContent align="start" className="w-72 space-y-3"><Label htmlFor="nickname">{t('What should the class call you?')}</Label><Input id="nickname" value={nickname} maxLength={24} onChange={(e) => set({ nickname: e.target.value })} /><p className="text-sm text-muted-foreground">{t('It stays on this device.')}</p></PopoverContent>
        </Popover>
        <span className="ms-auto"><LanguageMenu /></span>
      </div>
      <textarea ref={box} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void start(); } }} rows={3} maxLength={6000} aria-label={t('What do you want to learn?')} className="field-sizing-content max-h-72 min-h-24 w-full resize-none bg-transparent px-5 py-2.5 text-lg outline-none" />
      {(files.length > 0 || reading > 0) && (
        <ul className="flex flex-wrap gap-2 px-4 pb-2">
          {files.map((f) => <li key={f.id} className="flex items-center gap-2 rounded-lg border bg-background py-1 ps-2.5 text-sm">{f.dataUrl ? <ImageIcon className="size-4 text-brand" /> : <FileTextIcon className="size-4 text-brand" />}<span className="max-w-44 truncate">{f.name}</span><Button variant="ghost" size="icon-xs" aria-label={t('Remove {name}', { name: f.name })} onClick={() => setFiles(files.filter((x) => x.id !== f.id))}><XIcon /></Button></li>)}
          {reading > 0 && <li className="flex items-center gap-2 px-2 text-sm text-muted-foreground"><Spinner /> {t('Reading files')}</li>}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-1 px-3 pb-3">
        <Button variant="ghost" size="sm" onClick={() => picker.current?.click()}><PaperclipIcon /> <span className="max-sm:sr-only">{t('Add files')}</span></Button>
        <input ref={picker} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
        <Popover>
          <PopoverTrigger asChild><Button variant="ghost" size="sm"><GaugeIcon /> {t(PACES.find((p) => p.id === pace)!.name)}</Button></PopoverTrigger>
          <PopoverContent align="start" className="w-72 space-y-3"><p id="pace-label" className="text-sm font-medium">{t('Pace')}</p><ToggleGroup type="single" variant="outline" value={pace} onValueChange={(v) => v && set({ pace: v as Pace })} aria-labelledby="pace-label" className="w-full">{PACES.map((p) => <ToggleGroupItem key={p.id} value={p.id} className="flex-1 px-1">{t(p.name)}</ToggleGroupItem>)}</ToggleGroup><p className="text-sm text-muted-foreground">{t(PACES.find((p) => p.id === pace)!.note)}</p></PopoverContent>
        </Popover>
        <Button variant="ghost" size="sm" onClick={() => setCast(true)}><UsersIcon /> <span className="max-sm:sr-only">{t('Class')}</span></Button>
        <Popover>
          <PopoverTrigger asChild><Button variant="ghost" size="sm" aria-label={t('AI model')}><CpuIcon /> <span className="max-w-40 truncate max-md:sr-only">{hasAi ? model : t('Built-in')}</span></Button></PopoverTrigger>
          <PopoverContent align="start" className="w-80 space-y-3 text-sm">
            <p>{hasAi ? t('Lessons are written by this AI model.') : t('No AI key is set. Maths lessons are built in. Other subjects are made from your notes; ask the AI to use web search when needed.')}</p>
            {hasAi && siteInferway ? <p className="rounded-lg bg-muted p-3 font-mono text-xs break-all" dir="ltr">{model}<br /><span className="font-sans text-muted-foreground">{t('Fixed for this site’s Inferway AI.')}</span></p> : hasAi && <Input value={jobs.lessons} dir="ltr" onChange={(e) => set({ jobs: { ...jobs, lessons: e.target.value.trim() } })} aria-label={t('Model for lessons')} className="font-mono text-sm" />}
            <Button variant="outline" size="sm" asChild><Link href="/settings">{t('Model settings')}</Link></Button>
          </PopoverContent>
        </Popover>
        <Label className="h-8 gap-2 px-2 font-medium max-md:h-11"><Switch checked={interactive} onCheckedChange={setInteractive} /> {t('Interactive')}</Label>
        <div className="ms-auto flex items-center gap-1.5">
          <MicButton onText={(v) => onChange(value ? `${value} ${v}` : v)} size="icon" />
          <Button size="lg" className="rounded-full bg-sun px-5 font-semibold text-tile-ink hover:bg-sun/85 has-[>svg]:px-5 disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 dark:hover:bg-sun/85" onClick={() => void start()} disabled={busy || reading > 0 || (!value.trim() && !files.length)}>{busy ? <Spinner /> : null}{t('Enter Classroom')} <ArrowRightIcon className="rtl:rotate-180" /></Button>
        </div>
      </div>
      <Dialog open={cast} onOpenChange={setCast}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto scroll-thin sm:max-w-2xl"><DialogHeader><DialogTitle>{t('Who is in your class')}</DialogTitle><DialogDescription>{t('Change names, characters and voices for new lessons.')}</DialogDescription></DialogHeader><RosterEditor roles={roles} onChange={setRole} /></DialogContent>
      </Dialog>
    </div>
  );
}
