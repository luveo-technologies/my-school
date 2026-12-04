'use client';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { FileCheckIcon, FolderIcon, FolderPlusIcon, HammerIcon, MoreHorizontalIcon, SearchIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { Course } from '@/types';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { TOPIC_NAMES } from '@/lib/config';
import { useT } from '@/lib/i18n';
import { useLibrary } from '@/stores/library';
import { coverOf, toneVar } from '@/lib/tone';
import { useLearning } from '@/stores/learning';

function CourseCard({ course, onDelete }: { course: Course; onDelete: () => void }) {
  const t = useT();
  const { folders, move } = useLibrary();
  const quizzes = course.scenes.filter((s) => s.content?.type === 'quiz').length;
  const results = useLearning((s) => s.results);
  const done = new Set(results.filter((r) => r.courseId === course.id).map((r) => r.sceneId)).size;
  const first = course.scenes.find((x) => x.content?.type === 'slide')?.content;
  const photo = first?.type === 'slide' ? first.elements.find((e) => e.type === 'image') : undefined;
  return (
    <li style={toneVar(coverOf(course))} className="cover-glow group relative isolate flex h-48 overflow-hidden rounded-2xl bg-(--tone) transition-transform duration-200 hover:-translate-y-0.5">
      {/* An exercise-book cover: a spine, the picture from the first page, and a white label with the name. */}
      {photo && <img src={photo.src} alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover" />}
      <span className="relative w-3.5 shrink-0 bg-(--tone)" aria-hidden><span className="absolute inset-0 bg-tile-ink/20" /></span>
      <div className="on-cover m-3.5 flex min-w-0 flex-1 items-start gap-1 self-end rounded-xl py-3 ps-3.5 pe-1.5 [background-color:#fff]">
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] leading-snug font-bold tracking-tight"><Link href={`/classroom/${course.id}`} className="line-clamp-2 break-words outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring focus-visible:after:ring-inset">{course.title}</Link></h3>
          <p className="mt-1.5 border-t pt-1.5 text-sm text-muted-foreground">{course.scenes.length === 1 ? t('1 page') : t('{n} pages', { n: course.scenes.length })}{quizzes > 0 && ` · ${t('{a} of {b} quizzes done', { a: Math.min(done, quizzes), b: quizzes })}`}</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" className="relative z-10" aria-label={t('Options for {name}', { name: course.title })}><MoreHorizontalIcon /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuSub>
              <DropdownMenuSubTrigger><FolderIcon /> {t('Move to folder')}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem onSelect={() => void move(course.id, null)} disabled={!course.folderId}>{t('No folder')}</DropdownMenuItem>
                {folders.map((f) => <DropdownMenuItem key={f.id} disabled={course.folderId === f.id} onSelect={() => void move(course.id, f.id)}>{f.name}</DropdownMenuItem>)}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {course.scenes.length > 2 && <DropdownMenuItem asChild><Link href={`/pbl-v3?lesson=${encodeURIComponent(course.id)}`}><HammerIcon /> {t('Make a project from it')}</Link></DropdownMenuItem>}
            {course.scenes.length > 1 && <DropdownMenuItem asChild><Link href={`/daily?tab=papers&lesson=${encodeURIComponent(course.id)}`}><FileCheckIcon /> {t('Make model papers')}</Link></DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => void import('@/lib/export').then((m) => m.exportJson(course))}><UploadIcon /> {t('Save as a file')}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}><Trash2Icon /> {t('Delete')}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}
export function Library() {
  const t = useT();
  const { courses, folders, ready, remove, save, addFolder, renameFolder, removeFolder } = useLibrary();
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('all');
  const [naming, setNaming] = useState<{ id: string | null; name: string } | null>(null);
  const [deleting, setDeleting] = useState<Course | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const shown = useMemo(() => courses.filter((c) => (folder === 'all' || c.folderId === folder) && `${c.title} ${c.topic} ${TOPIC_NAMES[c.topic]?.si}`.toLowerCase().includes(query.toLowerCase())), [courses, folder, query]);
  const open = async (list: FileList | null) => {
    for (const f of Array.from(list ?? [])) {
      try {
        const course = await (await import('@/lib/export/import')).importCourse(f);
        await save(course);
        toast.success(t('Lesson added'), { description: course.title });
      } catch (e) { toast.error(e instanceof Error ? t(e.message) : t('That file could not be opened.')); }
    }
  };
  const saveName = async () => {
    if (!naming?.name.trim()) return;
    if (naming.id) await renameFolder(naming.id, naming.name.trim());
    else setFolder((await addFolder(naming.name.trim())).id);
    setNaming(null);
  };
  return (
    <section aria-labelledby="library" className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="library" className="me-auto text-xl font-bold tracking-tight">{t('My lessons')}</h2>
        <InputGroup className="w-full sm:w-56"><InputGroupInput value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('Search lessons')} /><InputGroupAddon><SearchIcon /></InputGroupAddon></InputGroup>
        <Button variant="outline" onClick={() => file.current?.click()}><UploadIcon /> {t('Open a file')}</Button>
        <input ref={file} type="file" accept=".json,.myschool,.maic" multiple className="hidden" onChange={(e) => { void open(e.target.files); e.target.value = ''; }} />
      </div>
      <div className="flex items-center gap-1.5 overflow-x-auto scroll-thin pb-1">
        <ToggleGroup type="single" value={folder} onValueChange={(v) => v && setFolder(v)} spacing={1} aria-label={t('Folders')} size="sm">
          <ToggleGroupItem value="all">{t('All')}</ToggleGroupItem>
          {folders.map((f) => <ToggleGroupItem key={f.id} value={f.id}><FolderIcon /> {f.name}</ToggleGroupItem>)}
        </ToggleGroup>
        {folder !== 'all' && <><Button variant="ghost" size="sm" onClick={() => setNaming({ id: folder, name: folders.find((f) => f.id === folder)?.name ?? '' })}>{t('Rename')}</Button><Button variant="ghost" size="sm" onClick={() => { void removeFolder(folder); setFolder('all'); }}>{t('Remove folder')}</Button></>}
        <Button variant="ghost" size="sm" onClick={() => setNaming({ id: null, name: '' })}><FolderPlusIcon /> {t('New folder')}</Button>
      </div>
      {!ready ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1].map((i) => <li key={i}><Skeleton className="aspect-[1/0.8] rounded-2xl" /></li>)}</ul>
      : shown.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map((c) => <CourseCard key={c.id} course={c} onDelete={() => setDeleting(c)} />)}</ul>
      : <Empty className="border"><EmptyHeader><EmptyTitle>{query ? t('No lesson matches that') : folder === 'all' ? t('No lessons yet') : t('Nothing in this folder yet')}</EmptyTitle><EmptyDescription>{query ? t('Try one word from the title.') : folder === 'all' ? t('Type any topic in the box above, or open a lesson file.') : t('Use the menu on a lesson to move it here.')}</EmptyDescription></EmptyHeader></Empty>}
      <Dialog open={!!naming} onOpenChange={(o) => !o && setNaming(null)}>
        <DialogContent><form onSubmit={(e) => { e.preventDefault(); void saveName(); }} className="grid gap-4"><DialogHeader><DialogTitle>{naming?.id ? t('Rename folder') : t('New folder')}</DialogTitle></DialogHeader><Input autoFocus value={naming?.name ?? ''} maxLength={40} onChange={(e) => setNaming((n) => n && { ...n, name: e.target.value })} aria-label={t('Folder name')} /><DialogFooter><Button type="submit" disabled={!naming?.name.trim()}>{t('Save')}</Button></DialogFooter></form></DialogContent>
      </Dialog>
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t('Delete this lesson?')}</AlertDialogTitle><AlertDialogDescription>{t('“{name}” is deleted everywhere it is saved. This cannot be undone.', { name: deleting?.title ?? '' })}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t('Keep it')}</AlertDialogCancel><AlertDialogAction onClick={() => { if (deleting) void remove(deleting.id); }}>{t('Delete')}</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
