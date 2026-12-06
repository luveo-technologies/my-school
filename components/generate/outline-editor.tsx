'use client';
import { useState } from 'react';
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, Code2Icon, GamepadIcon, GripVerticalIcon, HammerIcon, ListChecksIcon, PlusIcon, PresentationIcon, SlidersHorizontalIcon, Trash2Icon } from 'lucide-react';
import { cn } from 'cn';
import type { OutlineItem, QuestLength, QuestStyle } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { kindOf, PAGE_KINDS } from '@/lib/content/kinds';
import { useT } from '@/lib/i18n';
import { plainText } from '@/lib/math/plain';
import { LENGTHS, STYLES } from '@/lib/project/quest';
import { newId } from '@/lib/storage/db';
import { toneVar, type Tone } from '@/lib/tone';

export const KIND_LOOK: Record<string, { Icon: typeof HammerIcon; tone: Tone }> = {
  slide: { Icon: PresentationIcon, tone: 'iris' }, quiz: { Icon: ListChecksIcon, tone: 'sun' }, simulation: { Icon: SlidersHorizontalIcon, tone: 'sky' },
  game: { Icon: GamepadIcon, tone: 'coral' }, code: { Icon: Code2Icon, tone: 'sky' }, project: { Icon: HammerIcon, tone: 'mint' },
};
export function KindBadge({ kind, className }: { kind: string; className?: string }) {
  const { Icon, tone } = KIND_LOOK[kind] ?? KIND_LOOK.slide;
  return <span style={toneVar(tone)} className={cn('grid size-10 shrink-0 place-items-center rounded-2xl bg-(--tone) text-tile-ink', className)}><Icon className="size-5" aria-hidden /></span>;
}

export function OutlineEditor({ items, onChange }: { items: OutlineItem[]; onChange: (next: OutlineItem[]) => void }) {
  const t = useT();
  const [drag, setDrag] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  // A page the student changed is no longer the ready-made one, so its recipe goes.
  const patch = (id: string, p: Partial<OutlineItem>) => onChange(items.map((i) => (i.id === id ? ('type' in p || 'points' in p ? { id: i.id, title: i.title, type: i.type, ...(i.want ? { want: i.want } : {}), ...(i.quest ? { quest: i.quest } : {}), points: i.points, ...p } : { ...i, ...p }) : i)));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };
  return (
    <div className="space-y-2">
      <ol className="space-y-2">
        {items.map((item, i) => (
          <li key={item.id} draggable={open !== item.id} onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag !== null) move(drag, i); setDrag(null); }} onDragEnd={() => setDrag(null)} className={cn('group rounded-2xl border bg-card p-2.5 transition-colors animate-in fade-in slide-in-from-bottom-1 hover:border-brand/40', drag === i && 'opacity-40')}>
            <div className="flex items-center gap-2">
              <GripVerticalIcon className="-me-1 size-4 shrink-0 cursor-grab text-muted-foreground/60 max-md:hidden" aria-hidden />
              <KindBadge kind={kindOf(item)} className="max-sm:size-9" />
              <div className="min-w-0 flex-1">
                <Input value={item.title} onChange={(e) => patch(item.id, { title: e.target.value })} aria-label={t('Title of page {n}', { n: i + 1 })} className="h-8 border-transparent bg-transparent px-1.5 text-base font-semibold shadow-none hover:border-input md:text-base dark:bg-transparent" />
                <p className="bidi line-clamp-1 px-1.5 text-sm text-muted-foreground">{t(PAGE_KINDS[kindOf(item)].name)}{item.points[0] ? ` · ${plainText(item.points[0])}` : ''}</p>
              </div>
              <Button variant="ghost" size="icon-sm" aria-expanded={open === item.id} aria-label={t('Details of page {n}', { n: i + 1 })} onClick={() => setOpen(open === item.id ? null : item.id)}><ChevronDownIcon className={cn('transition-transform', open === item.id && 'rotate-180')} /></Button>
              <Button variant="ghost" size="icon-sm" onClick={() => onChange(items.filter((x) => x.id !== item.id))} disabled={items.length < 2} aria-label={t('Delete page {n}', { n: i + 1 })}><Trash2Icon /></Button>
            </div>
            {open === item.id && (
              <div className="space-y-3 px-2 pt-3 pb-1.5">
                <div className="flex flex-wrap items-end gap-3">
                  <Choice id={`kind-${item.id}`} label={t('Kind of page')} value={kindOf(item)} onChange={(k) => patch(item.id, { want: undefined, quest: undefined, ...PAGE_KINDS[k].item })} options={Object.entries(PAGE_KINDS).filter(([k]) => k !== 'code' || kindOf(item) === 'code').map(([k, v]) => [k, t(v.name)])} />
                  {item.type === 'pbl' && <>
                    <Choice id={`length-${item.id}`} label={t('How long')} value={item.quest?.length ?? 'auto'} onChange={(v) => patch(item.id, { quest: { ...item.quest, length: v === 'auto' ? undefined : (v as QuestLength) } })} options={[['auto', t('The app decides')], ...Object.entries(LENGTHS).map(([k, v]): [string, string] => [k, `${t(v.name)} · ${t(v.note)}`])]} />
                    <Choice id={`style-${item.id}`} label={t('Kind of project')} value={item.quest?.style ?? 'auto'} onChange={(v) => patch(item.id, { quest: { ...item.quest, style: v === 'auto' ? undefined : (v as QuestStyle) } })} options={[['auto', t('The app decides')], ...Object.entries(STYLES).map(([k, v]): [string, string] => [k, t(v.name)])]} />
                  </>}
                  <span className="ms-auto flex gap-1"><Button variant="outline" size="icon-sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={t('Move up')}><ArrowUpIcon /></Button><Button variant="outline" size="icon-sm" onClick={() => move(i, i + 1)} disabled={i === items.length - 1} aria-label={t('Move down')}><ArrowDownIcon /></Button></span>
                </div>
                <div className="space-y-1.5"><Label htmlFor={`points-${item.id}`}>{t('What this page says, one idea on each line')}</Label><Textarea id={`points-${item.id}`} rows={Math.min(7, Math.max(3, item.points.length + 1))} defaultValue={item.points.join('\n')} onChange={(e) => patch(item.id, { points: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12) })} /></div>
              </div>
            )}
          </li>
        ))}
      </ol>
      <Button variant="ghost" onClick={() => { const id = newId('p'); onChange([...items, { id, title: t('New page'), type: 'slide', points: [] }]); setOpen(id); }}><PlusIcon /> {t('Add a page')}</Button>
    </div>
  );
}
function Choice({ id, label, value, options, onChange }: { id: string; label: string; value: string; options: (readonly [string, string])[]; onChange: (v: string) => void }) {
  return <div className="min-w-0 space-y-1.5"><Label htmlFor={id}>{label}</Label><Select value={value} onValueChange={onChange}><SelectTrigger id={id} size="sm" className="max-w-full min-w-36"><SelectValue /></SelectTrigger><SelectContent>{options.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select></div>;
}
