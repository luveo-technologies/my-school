'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowRightIcon, BookOpenIcon, CheckIcon, FileTextIcon, GlobeIcon, HistoryIcon, ImageIcon, PaperclipIcon, PlusIcon, SendIcon, SquareIcon, SquarePenIcon, Trash2Icon, XIcon } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from 'cn';
import type { Material, StudyMessage } from '@/types';
import { Cover } from '@/components/app/header';
import { MicButton } from '@/components/app/mic-button';
import { Websites } from '@/components/app/websites';
import { Rich } from '@/components/maths/math-text';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Spinner } from '@/components/ui/spinner';
import { ACCEPT } from '@/lib/files';
import { useT } from '@/lib/i18n';
import { db } from '@/lib/storage/db';
import { coverOf, toneVar } from '@/lib/tone';
import { groupReview, useLearning } from '@/stores/learning';
import { useLibrary } from '@/stores/library';
import { JOBS, useStudy, type Job, type Ref } from '@/stores/study';
import { FileView, Picker } from './picker';

const FEW = 6;
const CARD = 'flex min-h-13 w-full items-center gap-3 rounded-xl border bg-card px-3 py-2 text-start text-[15px] font-medium outline-none hover:border-brand/50 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-brand aria-pressed:bg-brand-soft';

/** Opens the file picker of the device. The chosen files become what the chat is about. */
function useAddFiles(): { reading: boolean; pick: () => void; input: ReactNode } {
  const t = useT();
  const ref = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const add = async (list: File[]) => {
    if (!list.length) return;
    setReading(true);
    (await useStudy.getState().addFiles(list.slice(0, 8))).forEach((f) => toast.error(t(f)));
    setReading(false);
  };
  return { reading, pick: () => ref.current?.click(), input: <input ref={ref} type="file" multiple hidden accept={ACCEPT} onChange={(e) => { const list = Array.from(e.target.files ?? []); e.target.value = ''; void add(list); }} /> };
}
function Earlier({ short }: { short?: boolean }) {
  const t = useT();
  const { threads, currentId, openThread, removeThread } = useStudy();
  const [open, setOpen] = useState(false);
  const drop = async (id: string) => {
    const chat = threads.find((x) => x.id === id)!;
    await removeThread(id);
    toast(t('“{title}” deleted', { title: chat.title || t('New chat') }), { action: { label: t('Undo'), onClick: () => void db.threads.put(chat).then(() => useStudy.setState((s) => ({ threads: [chat, ...s.threads] }))) } });
  };
  if (!threads.some((x) => x.id !== currentId)) return null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button variant="ghost" size="sm"><HistoryIcon /> <span className={cn(short && 'max-sm:sr-only')}>{t('Earlier chats')}</span></Button></PopoverTrigger>
      <PopoverContent align="end" className="max-h-96 w-80 overflow-y-auto scroll-thin p-1.5">
        <ul>{threads.map((x) => (
          <li key={x.id} className="flex items-center rounded-md hover:bg-accent has-[[aria-current]]:bg-brand-soft">
            <button type="button" onClick={() => { openThread(x.id); setOpen(false); }} aria-current={x.id === currentId || undefined} className="min-h-11 min-w-0 flex-1 truncate rounded-md px-2.5 text-start text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">{x.title || t('New chat')}</button>
            <Button variant="ghost" size="icon-sm" onClick={() => void drop(x.id)} aria-label={t('Delete {name}', { name: x.title || t('New chat') })}><Trash2Icon /></Button>
          </li>
        ))}</ul>
      </PopoverContent>
    </Popover>
  );
}
function Message({ m }: { m: StudyMessage }) {
  const t = useT();
  const searching = useStudy((s) => s.searching);
  if (m.role === 'student') return <p className="ms-auto w-fit max-w-[85%] rounded-2xl rounded-ee-sm bg-primary px-4 py-2.5 text-[15px] whitespace-pre-line text-primary-foreground">{m.text}</p>;
  return (
    <div className="max-w-[94%] space-y-2.5 text-base leading-relaxed">
      {m.text ? m.text.split('\n').map((line, i) => (line ? <p key={i}><Rich text={t(line)} plain /></p> : null)) : <p className="flex items-center gap-2 text-muted-foreground"><Spinner aria-label={t('Working')} /> {searching && t('Searching the web')}</p>}
      <Websites list={m.sources} name="From these websites" />
      {m.quiz && <Button asChild><Link href={`/classroom/${m.quiz.id}`}>{t('Open the quiz')} · {t('{n} questions', { n: m.quiz.count })} <ArrowRightIcon className="rtl:rotate-180" /></Link></Button>}
    </div>
  );
}

export function StudyChat() {
  const t = useT();
  const { ready, load, threads, currentId, files, about, busy, web, setWeb, setAbout, newThread, send, stop } = useStudy();
  const courses = useLibrary((s) => s.courses);
  const libraryReady = useLibrary((s) => s.ready);
  const mistakes = useLearning((s) => groupReview(s.review).length > 0);
  const [text, setText] = useState('');
  const [picking, setPicking] = useState(false);
  const [shown, setShown] = useState<Material | null>(null);
  const upload = useAddFiles();
  const end = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const messages = threads.find((x) => x.id === currentId)?.messages;
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [messages, busy]);

  // Something that was deleted since is no longer part of the chat.
  const chosen = useMemo(() => about.filter((a) => courses.some((c) => c.id === a.id) || files.some((f) => f.id === a.id)), [about, courses, files]);
  const toggle = (r: Ref) => {
    setAbout(chosen.some((a) => a.id === r.id) ? chosen.filter((a) => a.id !== r.id) : [...chosen, r]);
    // On a phone this would open the keyboard over the list.
    if (matchMedia('(pointer: fine)').matches) area.current?.focus();
  };
  const go = (e?: FormEvent) => {
    e?.preventDefault();
    if (!text.trim() || busy) return;
    void send(text.trim());
    setText('');
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); go(); } };
  if (!ready || !libraryReady) return <div className="grid h-full place-items-center"><Spinner className="size-6" /></div>;

  const jobs: Job[] = [...(chosen.length ? (['quiz', 'idea', 'words'] as const) : mistakes ? (['quiz'] as const) : []), ...(mistakes && !messages?.length ? (['plan'] as const) : [])];
  const lessons = courses.filter((c) => c.scenes.length > 2);
  // What is chosen always stays in sight, also when it is an old one.
  const near = [...lessons.map((c) => ({ id: c.id, name: c.title, tone: coverOf(c), file: null as Material | null })), ...files.map((f) => ({ id: f.id, name: f.name, tone: null, file: f }))];
  const few = [...near.slice(0, FEW), ...near.slice(FEW).filter((x) => chosen.some((a) => a.id === x.id))];

  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col px-3 sm:px-6">
      {messages?.length ? (
        <div className="flex h-13 shrink-0 items-center gap-1 border-b">
          <h1 className="min-w-0 flex-1 truncate font-semibold">{threads.find((x) => x.id === currentId)?.title || t('Study chat')}</h1>
          <Earlier short />
          <Button variant="ghost" size="sm" onClick={() => { newThread(); setText(''); }}><SquarePenIcon /> <span className="max-sm:sr-only">{t('New chat')}</span></Button>
        </div>
      ) : null}
      <div role="log" aria-label={t('Messages')} aria-live="polite" tabIndex={0} className="min-h-0 flex-1 space-y-5 overflow-y-auto scroll-thin py-4 outline-none">
        {messages?.length ? messages.map((m) => <Message key={m.id} m={m} />) : (
          <>
            <Cover tone="sky" title={t('Study chat')} note={t('Choose a lesson or your own notes. Then ask about them, or get a quiz.')} />
            <section aria-labelledby="study-what" className="space-y-3 pt-2">
              <div className="flex min-h-9 items-center gap-2"><h2 id="study-what" className="me-auto text-xl font-bold tracking-tight">{t('What do you want to study?')}</h2><Earlier /></div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {few.map((x) => {
                  const on = chosen.some((a) => a.id === x.id);
                  return (
                    <li key={x.id}>
                      <button type="button" aria-pressed={on} onClick={() => toggle({ id: x.id, name: x.name })} className={CARD}>
                        {x.tone ? <span style={toneVar(x.tone)} className="h-8 w-1.5 shrink-0 rounded-full bg-(--tone)" aria-hidden /> : x.file?.dataUrl ? <ImageIcon className="size-5 shrink-0 text-brand" aria-hidden /> : <FileTextIcon className="size-5 shrink-0 text-brand" aria-hidden />}
                        <span className="line-clamp-2 min-w-0 flex-1 break-words">{x.name}</span>
                        {on && <CheckIcon className="size-4 shrink-0 text-brand" aria-hidden />}
                      </button>
                    </li>
                  );
                })}
                <li><button type="button" onClick={upload.pick} disabled={upload.reading} className={cn(CARD, 'border-dashed bg-transparent')}>{upload.reading ? <Spinner className="size-5" /> : <PaperclipIcon className="size-5 shrink-0 text-brand" aria-hidden />} {upload.reading ? t('Reading files') : t('Add my notes or a photo')}</button></li>
                {!near.length && <li><Link href="/" className={cn(CARD, 'border-dashed bg-transparent')}><PlusIcon className="size-5 shrink-0 text-brand" aria-hidden /> {t('Make a lesson')}</Link></li>}
              </ul>
              {near.length > FEW && <Button variant="ghost" size="sm" onClick={() => setPicking(true)}>{t('Show all {n}', { n: near.length })}</Button>}
            </section>
          </>
        )}
        <div ref={end} />
      </div>
      <div className="shrink-0 space-y-2 pb-3">
        {jobs.length > 0 && !busy && <div className="-mx-3 flex gap-2 overflow-x-auto scroll-thin px-3 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">{jobs.map((j) => <Button key={j} variant="outline" size="sm" className="shrink-0 rounded-full" onClick={() => void send(t(JOBS[j]), j)}>{t(JOBS[j])}</Button>)}</div>}
        <form onSubmit={go} className="rounded-2xl border bg-card focus-within:border-brand/60 focus-within:ring-2 focus-within:ring-brand/25">
          {(chosen.length > 0 || !!messages?.length) && (
            <ul aria-label={t('This chat is about')} className="flex flex-wrap items-center gap-1.5 px-3 pt-3">
              {chosen.map((a) => {
                const file = files.find((f) => f.id === a.id);
                const inside = <>{file ? <FileTextIcon className="size-3.5 shrink-0" aria-hidden /> : <BookOpenIcon className="size-3.5 shrink-0" aria-hidden />} <span className="truncate">{a.name}</span></>;
                const look = 'inline-flex min-w-0 items-center gap-1.5 rounded-full py-1 ps-2.5 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring';
                return (
                  <li key={a.id} className="inline-flex max-w-full items-center rounded-full bg-brand-soft text-sm">
                    {file ? <button type="button" onClick={() => setShown(file)} title={t('Read it')} className={look}>{inside}</button> : <Link href={`/classroom/${a.id}`} title={t('Open the lesson')} className={look}>{inside}</Link>}
                    <Button type="button" variant="ghost" size="icon-xs" className="rounded-full" aria-label={t('Remove {name}', { name: a.name })} onClick={() => setAbout(chosen.filter((x) => x.id !== a.id))}><XIcon /></Button>
                  </li>
                );
              })}
              {!!messages?.length && <li><Button type="button" variant="ghost" size="xs" className="rounded-full" onClick={() => setPicking(true)}><PlusIcon /> {t('Lesson or file')}</Button></li>}
            </ul>
          )}
          <div className="flex items-end gap-1 p-2 ps-4">
            <textarea ref={area} value={text} rows={1} maxLength={4000} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} aria-label={t('Your question')} className="field-sizing-content max-h-48 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-base outline-none" />
            <Button type="button" size="sm" variant="ghost" aria-pressed={web} onClick={() => setWeb(!web)} title={t('Search the web first')} className="h-9 rounded-full text-muted-foreground aria-pressed:bg-brand-soft aria-pressed:text-brand"><GlobeIcon /> <span className="max-sm:sr-only">{t('Web search')}</span></Button>
            <MicButton onText={(v) => setText((s) => (s ? `${s} ${v}` : v))} />
            {busy ? <Button type="button" size="icon" variant="outline" onClick={stop} aria-label={t('Stop')}><SquareIcon /></Button> : <Button type="submit" size="icon" disabled={!text.trim()} aria-label={t('Send')}><SendIcon className="rtl:rotate-180" /></Button>}
          </div>
        </form>
      </div>
      {upload.input}
      <Picker open={picking} onClose={() => setPicking(false)} chosen={chosen} onToggle={toggle} onRead={setShown} onAdd={upload.pick} reading={upload.reading} />
      <FileView file={shown} onClose={() => setShown(null)} />
    </div>
  );
}
