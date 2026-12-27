'use client';
import { useState } from 'react';
import { ArrowLeftIcon, ArrowRightIcon, MessagesSquareIcon, MessageSquareTextIcon, MousePointer2Icon, PauseIcon, PenToolIcon, PlayIcon, PlusIcon, SparklesIcon, SunMediumIcon, Trash2Icon, VideoIcon, XIcon } from 'lucide-react';
import { cn } from 'cn';
import type { Action, SlideElement, Role, SceneContent } from '@/types';
import { nameOf } from '@/components/app/avatar';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/lib/i18n';
import { plainText } from '@/lib/math/plain';
import { newId } from '@/lib/storage/db';

const SIGN = { SPEAK: MessageSquareTextIcon, SPOTLIGHT: SunMediumIcon, LASER_POINT: MousePointer2Icon, PLAY_VIDEO: VideoIcon, DISCUSSION: MessagesSquareIcon, ROUNDTABLE_DEBATE: MessagesSquareIcon, WHITEBOARD_DRAW: PenToolIcon, WHITEBOARD_OPEN: PenToolIcon, WHITEBOARD_HIDE: XIcon, WHITEBOARD_REMOVE: Trash2Icon, CONTINUE: PlayIcon, PAUSE: PauseIcon, INTERACTIVE_UPDATE: SparklesIcon };
const PART: Record<SlideElement['type'], string> = { text: 'Text', formula: 'Formula', image: 'Picture', table: 'Table', chart: 'Chart', shape: 'Shape', line: 'Line', icon: 'Icon', card: 'Card', video: 'Video', audio: 'Sound', code: 'Code', diagram: 'Diagram' };
const NAME = { SPEAK: 'Say', SPOTLIGHT: 'Light up', LASER_POINT: 'Point at', PLAY_VIDEO: 'Play video', DISCUSSION: 'Discuss', ROUNDTABLE_DEBATE: 'Discuss', WHITEBOARD_DRAW: 'Whiteboard', WHITEBOARD_OPEN: 'Open whiteboard', WHITEBOARD_HIDE: 'Close whiteboard', WHITEBOARD_REMOVE: 'Remove whiteboard', CONTINUE: 'Continue', PAUSE: 'Short pause', INTERACTIVE_UPDATE: 'Move the model' } as const;

/** The page's steps in the order they happen. */
export function Timeline({ actions, roles, content, selected, onSelect, onChange }: { actions: Action[]; roles: Role[]; content: SceneContent; selected: string | null; onSelect: (id: string | null) => void; onChange: (next: Action[]) => void }) {
  const t = useT();
  const [drag, setDrag] = useState<number | null>(null);
  const at = actions.findIndex((a) => a.id === selected);
  const a = actions[at];
  const elements = content.type === 'slide' ? content.elements : [];
  const label = (id: string) => { const e = elements.find((x) => x.id === id); return e ? (e.type === 'text' || e.type === 'card' ? plainText((e.type === 'card' ? e.title || e.big : undefined) || e.text || t('Card')).slice(0, 40) : t(PART[e.type])) : t('(removed)'); };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= actions.length || from === to) return;
    const next = [...actions];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };
  const patch = (p: object) => onChange(actions.map((x) => (x.id === selected ? ({ ...x, ...p } as Action) : x)));
  const add = (type: 'SPEAK' | 'SPOTLIGHT' | 'LASER_POINT' | 'DISCUSSION' | 'PLAY_VIDEO') => {
    const id = newId('a');
    const media = elements.find((e) => e.type === 'video' || e.type === 'audio');
    const made: Action = type === 'SPEAK' ? { id, type, role: 'teacher', text: '' } : type === 'DISCUSSION' ? { id, type, topic: '', turns: [{ role: 'curious', text: '' }, { role: 'teacher', text: '' }] } : { id, type, elementId: type === 'PLAY_VIDEO' ? (media?.id ?? '') : (elements[0]?.id ?? '') };
    onChange(at < 0 ? [...actions, made] : [...actions.slice(0, at + 1), made, ...actions.slice(at + 1)]);
    onSelect(id);
  };
  const person = (value: string, onValue: (v: string) => void) => <Select value={value} onValueChange={onValue}><SelectTrigger size="sm" className="w-40 shrink-0" aria-label={t('Who speaks')}><SelectValue /></SelectTrigger><SelectContent>{roles.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select>;
  return (
    <section className="border-t bg-card" aria-label={t('Timeline')}>
      <div className="flex items-center gap-2 overflow-x-auto scroll-thin px-3 py-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button size="sm" variant="outline" className="shrink-0"><PlusIcon /> {t('Add step')}</Button></DropdownMenuTrigger>
          <DropdownMenuContent>
            {(['SPEAK', 'SPOTLIGHT', 'LASER_POINT', 'DISCUSSION', 'PLAY_VIDEO'] as const).filter((x) => x === 'SPEAK' || x === 'DISCUSSION' || (x === 'PLAY_VIDEO' ? elements.some((e) => e.type === 'video' || e.type === 'audio') : elements.length)).map((x) => { const Icon = SIGN[x]; return <DropdownMenuItem key={x} onSelect={() => add(x)}><Icon /> {t(NAME[x])}</DropdownMenuItem>; })}
          </DropdownMenuContent>
        </DropdownMenu>
        {actions.map((x, i) => {
          const Icon = SIGN[x.type];
          const text = x.type === 'SPEAK' ? plainText(x.text) : x.type === 'DISCUSSION' || x.type === 'ROUNDTABLE_DEBATE' ? plainText(x.topic) : 'elementId' in x ? label(x.elementId) : '';
          return (
            <button key={x.id} type="button" draggable onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag !== null) move(drag, i); setDrag(null); }} onDragEnd={() => setDrag(null)} onClick={() => onSelect(x.id === selected ? null : x.id)} aria-pressed={x.id === selected} className={cn('flex h-12 w-44 shrink-0 items-center gap-2 rounded-md border px-2.5 text-start text-xs outline-none hover:border-brand/50 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-brand aria-pressed:bg-brand-soft', drag === i && 'opacity-40')}>
              <Icon className="size-4 shrink-0 text-brand" /><span className="min-w-0"><span className="block font-medium">{x.type === 'SPEAK' ? nameOf(roles, x.role) : t(NAME[x.type])}</span><span className="block truncate text-muted-foreground">{text || '…'}</span></span>
            </button>
          );
        })}
      </div>
      {a && (
        <div className="flex items-start gap-2 border-t px-3 py-2.5">
          {a.type === 'SPEAK' && <>{person(a.role, (role) => patch({ role }))}<Textarea rows={2} value={a.text} onChange={(e) => patch({ text: e.target.value, si: undefined })} aria-label={t('What they say')} className="min-h-0 flex-1" /></>}
          {'elementId' in a && <Select value={a.elementId} onValueChange={(elementId) => patch({ elementId })}><SelectTrigger size="sm" className="w-72" aria-label={t('What to point at')}><SelectValue /></SelectTrigger><SelectContent>{elements.filter((e) => a.type !== 'PLAY_VIDEO' || e.type === 'video' || e.type === 'audio').map((e) => <SelectItem key={e.id} value={e.id}>{label(e.id)}</SelectItem>)}</SelectContent></Select>}
          {(a.type === 'DISCUSSION' || a.type === 'ROUNDTABLE_DEBATE') && (
            <div className="flex-1 space-y-2">
              <Textarea rows={1} value={a.topic} onChange={(e) => patch({ topic: e.target.value })} aria-label={t('Topic')} className="min-h-0" />
              {a.turns.map((turn, i) => <div key={i} className="flex gap-2">{person(turn.role, (role) => patch({ turns: a.turns.map((x, k) => (k === i ? { ...x, role } : x)) }))}<Textarea rows={1} value={turn.text} onChange={(e) => patch({ turns: a.turns.map((x, k) => (k === i ? { role: x.role, text: e.target.value } : x)) })} aria-label={t('What they say')} className="min-h-0 flex-1" /><Button variant="ghost" size="icon-sm" onClick={() => patch({ turns: a.turns.filter((_, k) => k !== i) })} aria-label={t('Delete')}><Trash2Icon /></Button></div>)}
              <Button size="sm" variant="ghost" onClick={() => patch({ turns: [...a.turns, { role: 'curious', text: '' }] })}><PlusIcon /> {t('Add a line')}</Button>
            </div>
          )}
          {(a.type === 'WHITEBOARD_DRAW' || a.type === 'INTERACTIVE_UPDATE') && <p className="flex-1 py-1 text-sm text-muted-foreground">{a.type === 'WHITEBOARD_DRAW' ? t('{n} shapes are drawn here. You can move or delete this step.', { n: a.shapes.length }) : t('This step moves the model for the class.')}</p>}
          <div className="ms-auto flex shrink-0"><Button variant="ghost" size="icon-sm" onClick={() => move(at, at - 1)} disabled={at === 0} aria-label={t('Earlier')}><ArrowLeftIcon /></Button><Button variant="ghost" size="icon-sm" onClick={() => move(at, at + 1)} disabled={at === actions.length - 1} aria-label={t('Later')}><ArrowRightIcon /></Button><Button variant="ghost" size="icon-sm" className="text-destructive" onClick={() => { onChange(actions.filter((x) => x.id !== a.id)); onSelect(null); }} aria-label={t('Delete')}><Trash2Icon /></Button></div>
        </div>
      )}
    </section>
  );
}
