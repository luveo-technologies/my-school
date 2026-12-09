'use client';
/** "Create new project": from one of the student's lessons, or from an idea they type. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpenIcon, BoxIcon, CheckIcon, ClipboardListIcon, FlaskConicalIcon, LightbulbIcon, PaletteIcon, PresentationIcon, PuzzleIcon, ScrollTextIcon, SparklesIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { QuestLength, QuestStyle } from '@/types';
import { MicButton } from '@/components/app/mic-button';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useHasAi } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { createProject } from '@/lib/project/create';
import { LENGTHS, STYLES } from '@/lib/project/quest';
import { coverOf, toneVar } from '@/lib/tone';
import { useLibrary } from '@/stores/library';

type Source = 'lesson' | 'idea';
const ICON: Record<QuestStyle, typeof BoxIcon> = { challenge: PuzzleIcon, experiment: FlaskConicalIcon, model: BoxIcon, survey: ClipboardListIcon, story: ScrollTextIcon, design: PaletteIcon, teach: PresentationIcon };
const CHOICE = 'group/choice h-auto min-h-full w-full justify-start gap-3 px-3 py-2.5 text-start font-normal whitespace-normal data-[state=on]:border-brand data-[state=on]:bg-brand-soft';
const day = (at: number, lang: string) => new Date(at).toLocaleString(lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function CreateProject({ open, lessonId, onClose }: { open: boolean; lessonId?: string; onClose: () => void }) {
  return <Dialog open={open} onOpenChange={(v) => !v && onClose()}><DialogContent className="flex max-h-[90dvh] flex-col gap-5 sm:max-w-2xl">{open && <Form lessonId={lessonId} onClose={onClose} />}</DialogContent></Dialog>;
}
function Form({ lessonId, onClose }: { lessonId?: string; onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const hasAi = useHasAi();
  // A quiz made in the study chat is saved like a lesson, but it has nothing to build from.
  const all = useLibrary((s) => s.courses);
  const lessons = useMemo(() => all.filter((c) => c.scenes.length > 2), [all]);
  const [source, setSource] = useState<Source>(lessons.length ? 'lesson' : 'idea');
  const [picked, setPicked] = useState(lessonId ?? '');
  const [idea, setIdea] = useState('');
  const [length, setLength] = useState<QuestLength>('quick');
  const [style, setStyle] = useState<QuestStyle | 'auto'>('auto');
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const work = useRef<AbortController | null>(null);
  useEffect(() => () => work.current?.abort(), []);
  const lesson = source === 'lesson' ? lessons.find((c) => c.id === picked) : undefined;
  const ready = source === 'lesson' ? !!lesson : idea.trim().length > 2;
  const make = async () => {
    if (!ready || busy) return;
    setBusy(true);
    const mine = (work.current = new AbortController());
    try {
      const { id, warning } = await createProject({ lesson, idea: lesson && !hasAi ? '' : idea, quest: { length, ...(style === 'auto' ? {} : { style }) }, ai: hasAi }, mine.signal, setWords);
      if (warning) toast(t(warning));
      router.push(`/project-workspace/${id}`);
    } catch (error) {
      if (mine.signal.aborted) return;
      toast.error(t(error instanceof Error ? error.message : 'That did not work. Try again.'));
      setBusy(false);
    }
  };
  const wish = (
    <div className="space-y-1.5">
      <Label htmlFor="project-idea">{source === 'lesson' ? t('Anything special?') : t('What should the project be about?')}</Label>
      <div className="flex items-start gap-2"><Textarea id="project-idea" rows={3} maxLength={600} value={idea} disabled={busy} onChange={(e) => setIdea(e.target.value)} className="flex-1" /><MicButton onText={(v) => setIdea((s) => (s ? `${s} ${v}` : v))} /></div>
      <p className="text-sm text-muted-foreground">{source === 'lesson' ? t('Leave it empty and the AI decides.') : t('One sentence is enough.')}</p>
    </div>
  );
  return (
    <>
      <DialogHeader><DialogTitle>{t('Create new project')}</DialogTitle><DialogDescription>{t('A path of levels. You learn, make something, and show it.')}</DialogDescription></DialogHeader>
      <div className="-mx-1 min-h-0 flex-1 space-y-5 overflow-y-auto scroll-thin px-1 pb-1">
        <ToggleGroup type="single" variant="outline" spacing={2} value={source} disabled={busy} onValueChange={(v) => v && setSource(v as Source)} aria-label={t('What to build from')} className="grid w-full grid-cols-2 gap-2">
          <ToggleGroupItem value="lesson" className={CHOICE}><BookOpenIcon className="size-5 text-brand" /> <span className="font-medium">{t('One of my lessons')}</span></ToggleGroupItem>
          <ToggleGroupItem value="idea" className={CHOICE}><LightbulbIcon className="size-5 text-brand" /> <span className="font-medium">{t('My own idea')}</span></ToggleGroupItem>
        </ToggleGroup>
        {source === 'idea' ? wish : lessons.length ? (
          <div className="space-y-1.5">
            <p id="which-lesson" className="text-sm font-medium">{t('Which lesson?')}</p>
            <ToggleGroup type="single" variant="outline" orientation="vertical" spacing={1} value={picked} disabled={busy} onValueChange={(v) => { if (v) setPicked(v); }} aria-labelledby="which-lesson" className="flex max-h-60 w-full flex-col items-stretch gap-1.5 overflow-y-auto scroll-thin p-0.5">
              {lessons.map((c) => (
                <ToggleGroupItem key={c.id} value={c.id} className={CHOICE}>
                  <span style={toneVar(coverOf(c))} className="h-8 w-1.5 shrink-0 rounded-full bg-(--tone)" aria-hidden />
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{c.title}</span><span className="block text-sm text-muted-foreground">{t('{n} pages', { n: c.scenes.length })} · {day(c.createdAt, document.documentElement.lang)}</span></span>
                  <CheckIcon className="size-4 text-brand group-data-[state=off]/choice:invisible" aria-hidden />
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        ) : <p className="rounded-xl border p-4 text-muted-foreground">{t('You have no lessons yet.')} <Link href="/" className="font-medium text-brand underline underline-offset-4">{t('Make a lesson')}</Link></p>}
        {lesson && hasAi && wish}
        <div className="space-y-1.5">
          <p id="how-long" className="text-sm font-medium">{t('How long?')}</p>
          <ToggleGroup type="single" variant="outline" spacing={2} value={length} disabled={busy} onValueChange={(v) => v && setLength(v as QuestLength)} aria-labelledby="how-long" className="grid w-full gap-2 sm:grid-cols-3">
            {(Object.keys(LENGTHS) as QuestLength[]).map((k) => <ToggleGroupItem key={k} value={k} className={CHOICE}><span><span className="block font-bold">{t(LENGTHS[k].name)}</span><span className="block text-sm text-muted-foreground">{t(LENGTHS[k].note)}</span></span></ToggleGroupItem>)}
          </ToggleGroup>
        </div>
        <div className="space-y-1.5">
          <p id="what-kind" className="text-sm font-medium">{t('What kind of project?')}</p>
          <ToggleGroup type="single" variant="outline" spacing={2} value={style} disabled={busy} onValueChange={(v) => v && setStyle(v as QuestStyle | 'auto')} aria-labelledby="what-kind" className="grid w-full gap-2 sm:grid-cols-2">
            <ToggleGroupItem value="auto" className={CHOICE}><SparklesIcon className="size-5 shrink-0 text-brand" /><span><span className="block font-medium">{hasAi ? t('The AI decides') : t('The app decides')}</span><span className="block text-sm text-muted-foreground">{t('What fits the topic best')}</span></span></ToggleGroupItem>
            {(Object.keys(STYLES) as QuestStyle[]).map((k) => { const Icon = ICON[k]; return <ToggleGroupItem key={k} value={k} className={CHOICE}><Icon className="size-5 shrink-0 text-brand" /><span><span className="block font-medium">{t(STYLES[k].name)}</span><span className="block text-sm text-muted-foreground">{t(STYLES[k].note)}</span></span></ToggleGroupItem>; })}
          </ToggleGroup>
        </div>
      </div>
      <DialogFooter className="items-center">
        {busy && hasAi && <p role="status" className="me-auto min-w-0 flex-1 text-sm text-muted-foreground">{words ? <span className="bidi line-clamp-1">{words}</span> : t('The AI is making the levels. This can take a minute.')}</p>}
        <Button variant="outline" onClick={onClose}>{t('Cancel')}</Button>
        <Button onClick={() => void make()} disabled={!ready || busy}>{busy && <Spinner />}{t('Make my project')}</Button>
      </DialogFooter>
    </>
  );
}
