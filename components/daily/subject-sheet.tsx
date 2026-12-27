'use client';
/** One subject: its school book, its chapters, the student's own topics, and what the levels are about next. */
import { useRef, useState } from 'react';
import { BookIcon, CheckIcon, FileUpIcon, PlayIcon, PlusIcon, Trash2Icon, XIcon } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from 'cn';
import type { Subject } from '@/types';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useT } from '@/lib/i18n';
import { BOOK_FILES } from '@/lib/books/read';
import { levelName } from '@/lib/papers/format';
import { unitsOf } from '@/lib/quests/days';
import { starters } from '@/lib/quests/source';
import { useDaily } from '@/stores/daily';
import { useLibrary } from '@/stores/library';
import { LevelFields } from './choose-subjects';
import { OfficialBook } from './official-book';
import { BookLessonButton } from './book-lesson';
import { SubjectIcon } from './subject-icon';

export function SubjectSheet({ id, finished, onClose }: { id: string | null; finished: Set<string>; onClose: () => void }) {
  const t = useT();
  const subject = useDaily((s) => s.subjects.find((x) => x.id === id));
  return (
    <Sheet open={!!subject} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-lg">
        {subject && <><SheetHeader className="flex-row items-center gap-3 border-b pe-12"><SubjectIcon kind={subject.kind} /><div><SheetTitle className="text-xl">{t(subject.name)}</SheetTitle><SheetDescription>{levelName(subject, t)}</SheetDescription></div></SheetHeader><Body key={subject.id} subject={subject} finished={finished} onClose={onClose} /></>}
      </SheetContent>
    </Sheet>
  );
}
/** Uploads a school book and shows how far the reading is. */
export function BookUpload({ subjectId, small }: { subjectId: string; small?: boolean }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [at, setAt] = useState<{ name: string; n: number; of: number } | null>(null);
  const add = async (list: FileList | null) => {
    for (const file of [...(list ?? [])]) {
      setAt({ name: file.name, n: 0, of: 1 });
      try {
        const book = await useDaily.getState().addBook(subjectId, file, (n, of) => setAt({ name: file.name, n, of }));
        toast.success(t(book.chapters.length === 1 ? '1 chapter found in “{name}”' : '{n} chapters found in “{name}”', { n: book.chapters.length, name: book.name }));
      } catch (e) { toast.error(t(e instanceof Error ? e.message : 'That file could not be read.')); }
    }
    setAt(null);
  };
  if (at) return <div role="status" className="space-y-3 rounded-3xl border-2 border-brand bg-brand-soft p-5"><p className="font-semibold"><span className="bidi line-clamp-1">{at.name}</span></p><div className="h-2.5 overflow-hidden rounded-full bg-background" aria-hidden><div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${(at.n / at.of) * 100}%` }} /></div><p className="text-sm text-muted-foreground tabular-nums">{at.of > 1 ? t('Reading page {a} of {b}', { a: at.n, b: at.of }) : t('Opening the book')}</p></div>;
  return (
    <>
      {small ? <Button variant="outline" size="sm" onClick={() => input.current?.click()}><PlusIcon /> {t('Add another book')}</Button> : (
        <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); }} className={cn('flex w-full flex-col items-center gap-2 rounded-3xl border-3 border-dashed px-5 py-8 text-center outline-none hover:border-brand hover:bg-brand-soft focus-visible:ring-3 focus-visible:ring-ring', over && 'border-brand bg-brand-soft')}>
          <span className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand"><FileUpIcon className="size-7" /></span>
          <span className="text-lg font-bold">{t('Upload your school book')}</span>
          <span className="text-sm text-muted-foreground">{t('PDF, text or a photo. The app finds the chapters, and the book stays with your own work.')}</span>
        </button>
      )}
      <input ref={input} type="file" multiple hidden accept={BOOK_FILES} onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
    </>
  );
}
function Body({ subject, finished, onClose }: { subject: Subject; finished: Set<string>; onClose: () => void }) {
  const t = useT();
  const books = useDaily((s) => s.books);
  const lessons = useLibrary((s) => s.courses);
  const { change, removeSubject, removeBook } = useDaily.getState();
  const [topic, setTopic] = useState('');
  const mine = books.filter((b) => b.subjectId === subject.id);
  const units = unitsOf(subject, books, starters(subject));
  const add = (title: string, lessonId?: string) => {
    const name = title.trim().slice(0, 120);
    if (!name || subject.topics.some((x) => x.title.toLowerCase() === name.toLowerCase())) return;
    void change(subject.id, { topics: [...subject.topics, { title: name, ...(lessonId ? { lessonId } : {}) }], ...(!mine.length && !subject.topics.length ? { at: 0, step: 0 } : {}) });
    setTopic('');
  };
  const remove = async () => {
    onClose();
    const undo = await removeSubject(subject.id);
    toast(t('“{title}” deleted', { title: t(subject.name) }), { action: { label: t('Undo'), onClick: () => void undo() } });
  };
  return (
    <div className="min-h-0 flex-1 space-y-8 overflow-y-auto scroll-thin p-4 sm:p-5">
      <section className="space-y-3">
        <h3 className="font-bold">{t('School book')}</h3>
        {mine.map((b) => <div key={b.id} className="flex items-center gap-3 rounded-2xl border bg-card p-3"><BookIcon className="size-5 shrink-0 text-brand" aria-hidden /><div className="min-w-0 flex-1"><p className="bidi truncate font-semibold">{b.name}</p><p className="text-sm text-muted-foreground">{t('{n} pages', { n: b.pages })} · {t(b.chapters.length === 1 ? '1 chapter' : '{n} chapters', { n: b.chapters.length })}</p>{b.source && <a href={b.source.url} target="_blank" rel="noreferrer" className="block truncate text-xs text-brand underline underline-offset-4">{t('Official textbook source')}</a>}</div><BookLessonButton subject={subject} book={b} /><Button variant="ghost" size="icon-sm" onClick={() => void removeBook(b.id)} aria-label={t('Remove {name}', { name: b.name })}><Trash2Icon /></Button></div>)}
        <BookUpload subjectId={subject.id} small={mine.length > 0} />
        <OfficialBook subject={subject} />
      </section>
      <section className="space-y-3">
        <div><h3 className="font-bold">{mine.length ? t('Chapters') : t('Topics')}</h3><p className="text-sm text-muted-foreground">{!mine.length && !subject.topics.length ? t('These are only to begin with. Add your book or your own topics, and they go away.') : t('Press one to do it next. Every one has three levels.')}</p></div>
        {!units.length && <p className="rounded-2xl border border-dashed p-4 text-muted-foreground">{t('Add a book or a topic, and the levels are about that.')}</p>}
        <ol className="space-y-1.5">
          {units.map((u, i) => {
            const now = i === subject.at;
            const ok = finished.has(`${subject.id}/${u.title}`);
            const own = subject.topics.findIndex((x) => x.title === u.title && !u.book);
            return (
              <li key={`${i}${u.title}`} className="flex items-center gap-1">
                <button type="button" aria-current={now ? 'step' : undefined} onClick={() => { if (!now) { void change(subject.id, { at: i, step: 0 }); toast(t('Next: {title}', { title: u.title })); } }} className={cn('flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-2xl border-2 px-3 py-2 text-start outline-none focus-visible:ring-3 focus-visible:ring-ring', now ? 'border-brand bg-brand-soft' : 'border-transparent hover:bg-accent')}>
                  <span className={cn('grid size-8 shrink-0 place-items-center rounded-full bg-muted text-sm font-bold tabular-nums', ok && 'bg-good text-white', now && !ok && 'bg-primary text-primary-foreground')}>{ok ? <CheckIcon className="size-4.5" strokeWidth={3} aria-label={t('Finished')} /> : now ? <PlayIcon className="size-4 fill-current" aria-hidden /> : i + 1}</span>
                  <span className="min-w-0 flex-1"><span className="bidi line-clamp-2 font-semibold">{u.title}</span>{now && <span className="block text-sm text-muted-foreground">{t('Level {a} of {b} is next', { a: subject.step + 1, b: 3 })}</span>}</span>
                </button>
                {own >= 0 && <Button variant="ghost" size="icon-sm" onClick={() => void change(subject.id, { topics: subject.topics.filter((_, k) => k !== own), at: 0, step: 0 })} aria-label={t('Remove {name}', { name: u.title })}><XIcon /></Button>}
              </li>
            );
          })}
        </ol>
        <form onSubmit={(e) => { e.preventDefault(); add(topic); }} className="flex gap-2"><Input value={topic} maxLength={120} onChange={(e) => setTopic(e.target.value)} placeholder={t('Add a topic, such as “Volcanoes”')} aria-label={t('Add a topic')} /><Button type="submit" variant="outline" disabled={!topic.trim()}>{t('Add')}</Button></form>
        {lessons.length > 0 && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="sm"><PlusIcon /> {t('Add one of my lessons')}</Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="max-h-72 w-72 overflow-y-auto scroll-thin">{lessons.slice(0, 40).map((c) => <DropdownMenuItem key={c.id} onSelect={() => add(c.title, c.id)}><span className="bidi truncate">{c.title}</span></DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>}
      </section>
      <section className="space-y-3"><h3 className="font-bold">{t('What are you learning for?')}</h3><LevelFields value={{ standard: subject.standard, grade: subject.grade, exam: subject.exam ?? '' }} onChange={(v) => void change(subject.id, { standard: v.standard, grade: v.grade, exam: v.exam })} /></section>
      <Button variant="ghost" className="text-destructive" onClick={() => void remove()}><Trash2Icon /> {t('Remove this subject')}</Button>
    </div>
  );
}
