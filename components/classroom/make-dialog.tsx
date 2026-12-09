'use client';
/** Adds a simulation, a game, code or a project to the open lesson, or asks the AI to change one. */
import { useMemo, useState } from 'react';
import { Code2Icon, GamepadIcon, HammerIcon, ListChecksIcon, PresentationIcon, SlidersHorizontalIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { Course, Make } from '@/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useHasAi } from '@/lib/api';
import { aboutCode, builtInMake, materialOf, usedIn } from '@/lib/content/make';
import { useT } from '@/lib/i18n';
import { usePlayer } from '@/stores/player';
import { addPage, changePage } from '@/stores/run';

const KINDS: { id: Make; name: string; note: string; idea: string; Icon: typeof HammerIcon }[] = [
  { id: 'slide', name: 'Slide', note: 'Explain one more thing', idea: 'For example: a page about the roots of a plant', Icon: PresentationIcon },
  { id: 'quiz', name: 'Quiz', note: 'New questions about this lesson', idea: 'For example: five questions about the key words', Icon: ListChecksIcon },
  { id: 'simulation', name: 'Simulation', note: 'Change things and see what happens', idea: 'For example: let me change the slope and see how fast the river flows', Icon: SlidersHorizontalIcon },
  { id: 'game', name: 'Game', note: 'Play with what you learned', idea: 'For example: a game where I sort animals into food chains before time runs out', Icon: GamepadIcon },
  { id: 'project', name: 'Project', note: 'Levels, stars and something real to do', idea: 'For example: a short project about the plants in my garden', Icon: HammerIcon },
  { id: 'code', name: 'Code', note: 'Write a little code and run it', idea: 'For example: draw a bar chart of rainfall in Kandy', Icon: Code2Icon },
];
export type MakeMode = 'add' | 'change' | null;

export function MakeDialog({ course, index, mode, onClose }: { course: Course; index: number; mode: MakeMode; onClose: () => void }) {
  return <Dialog open={!!mode} onOpenChange={(v) => !v && onClose()}><DialogContent className="sm:max-w-lg">{mode === 'change' ? <Change course={course} index={index} onClose={onClose} /> : <Add course={course} index={index} onClose={onClose} />}</DialogContent></Dialog>;
}
function Add({ course, index, onClose }: { course: Course; index: number; onClose: () => void }) {
  const t = useT();
  const hasAi = useHasAi();
  const kinds = useMemo(() => KINDS.filter((k) => k.id !== 'code' || aboutCode(course)), [course]);
  // Without a model, only what this lesson has enough words, dates or a ready simulation for.
  const can = useMemo(() => {
    const ask = { id: 'try', title: course.title, topic: course.topic, material: materialOf(course), seed: 1, used: usedIn(course.scenes) };
    return new Set(kinds.filter((k) => hasAi || builtInMake(k.id, ask)).map((k) => k.id));
  }, [course, hasAi, kinds]);
  const [picked, setPicked] = useState<Make | null>(null);
  const [wish, setWish] = useState('');
  const kind = kinds.find((k) => k.id === (picked ?? [...can][0]));
  const make = async () => {
    if (!kind) return;
    onClose();
    usePlayer.getState().goTo(await addPage(course.id, index, kind.id, hasAi ? wish : ''));
  };
  return (
    <>
      <DialogHeader><DialogTitle>{t('Add something to do')}</DialogTitle><DialogDescription>{hasAi ? t('The AI makes it for this lesson, and the app tests it before you see it.') : t('Made from the words and facts of this lesson. With an AI key in Settings you can ask for anything you like.')}</DialogDescription></DialogHeader>
      <ToggleGroup type="single" variant="outline" spacing={2} value={kind?.id ?? ''} onValueChange={(v) => v && setPicked(v as Make)} aria-label={t('What to make')} className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
        {kinds.map(({ id, name, note, Icon }) => (
          <ToggleGroupItem key={id} value={id} disabled={!can.has(id)} className="h-auto min-h-16 w-full justify-start gap-3 px-3 py-2.5 text-start whitespace-normal data-[state=on]:border-brand data-[state=on]:bg-brand-soft">
            <Icon className="size-5 shrink-0 text-brand" />
            <span><span className="block font-medium">{t(name)}</span><span className="block text-sm font-normal text-muted-foreground">{can.has(id) ? t(note) : t('Nothing more to make without an AI key')}</span></span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {hasAi && kind && <div className="space-y-1.5"><Label htmlFor="wish">{t('What should it be about?')}</Label><Textarea id="wish" rows={3} placeholder={t(kind.idea)} maxLength={600} value={wish} onChange={(e) => setWish(e.target.value)} /><p className="text-sm text-muted-foreground">{t('Leave it empty and the AI decides.')}</p></div>}
      <DialogFooter><Button variant="outline" onClick={onClose}>{t('Cancel')}</Button><Button onClick={() => void make()} disabled={!kind}>{t('Make it')}</Button></DialogFooter>
    </>
  );
}
function Change({ course, index, onClose }: { course: Course; index: number; onClose: () => void }) {
  const t = useT();
  const [wish, setWish] = useState('');
  const [busy, setBusy] = useState(false);
  const change = async () => {
    setBusy(true);
    try {
      await changePage(course.id, course.scenes[index].id, wish.trim());
      onClose();
    } catch (error) {
      toast.error(t(error instanceof Error ? error.message : 'That did not work. Try again.'));
      setBusy(false);
    }
  };
  return (
    <>
      <DialogHeader><DialogTitle>{t('Change this page')}</DialogTitle><DialogDescription>{t('Say what should be different. The AI makes a new version, and the app tests it.')}</DialogDescription></DialogHeader>
      <div className="space-y-1.5"><Label htmlFor="change">{t('What should change?')}</Label><Textarea id="change" rows={3} maxLength={1200} value={wish} disabled={busy} onChange={(e) => setWish(e.target.value)} /></div>
      <DialogFooter><Button variant="outline" onClick={onClose}>{t('Cancel')}</Button><Button onClick={() => void change()} disabled={busy || !wish.trim()}>{busy && <Spinner />}{busy ? t('Making and testing') : t('Change it')}</Button></DialogFooter>
    </>
  );
}
