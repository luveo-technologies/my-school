'use client';
import { useId, type ReactNode } from 'react';
import { ArrowDownIcon, ArrowUpIcon, CopyIcon, Trash2Icon } from 'lucide-react';
import type { CardLook, Ground, ShapeName, SlideContent, SlideElement, Tone } from '@/types';
import { ICON_NAMES } from '@/lib/content/icons';
import { Glyph } from '../icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useT } from '@/lib/i18n';

const TONES: { id: Tone; name: string; className: string }[] = [
  { id: 'ink', name: 'Black', className: 'bg-foreground' }, { id: 'muted', name: 'Grey', className: 'bg-muted-foreground' }, { id: 'primary', name: 'Blue', className: 'bg-primary' },
  { id: 'amber', name: 'Amber', className: 'bg-warn' }, { id: 'emerald', name: 'Green', className: 'bg-good' }, { id: 'red', name: 'Red', className: 'bg-destructive' },
  { id: 'sky', name: 'Light blue', className: 'bg-[var(--sky-line)]' }, { id: 'violet', name: 'Purple', className: 'bg-[var(--violet-line)]' }, { id: 'coral', name: 'Orange', className: 'bg-[var(--coral-line)]' },
];
const GROUND_NAMES: Record<Ground, string> = { paper: 'Plain', grid: 'Squared paper', dots: 'Dotted paper', violet: 'Blue paper', cover: 'Colour of the lesson', sand: 'Sand', sky: 'Sky', mint: 'Mint', rose: 'Rose', night: 'Night', ocean: 'Ocean', forest: 'Forest', plum: 'Plum', dusk: 'Dusk' };
const SHAPE_NAMES: Record<ShapeName, string> = { rect: 'Box', ellipse: 'Circle', pill: 'Pill', ring: 'Ring', triangle: 'Triangle', diamond: 'Diamond', hexagon: 'Hexagon', star: 'Star', blob: 'Blob' };
const LOOK_NAMES: Record<CardLook, string> = { soft: 'Soft', solid: 'Full colour', line: 'Outline', plain: 'No box' };
function Pick<T extends string>({ label, value, names, onChange }: { label: string; value: T; names: Record<T, string>; onChange: (v: T) => void }) {
  const t = useT();
  return <Row label={label}>{(id) => <Select value={value} onValueChange={(v) => onChange(v as T)}><SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger><SelectContent>{(Object.entries(names) as [T, string][]).map(([k, n]) => <SelectItem key={k} value={k}>{t(n)}</SelectItem>)}</SelectContent></Select>}</Row>;
}
function Icons({ value, onChange, empty }: { value?: string; onChange: (name: string | undefined) => void; empty?: boolean }) {
  const t = useT();
  return <div className="space-y-1.5"><p className="font-medium">{t('Icon')}</p><div className="grid max-h-40 grid-cols-7 gap-1 overflow-y-auto scroll-thin rounded-lg border p-1.5" role="radiogroup" aria-label={t('Icon')}>{ICON_NAMES.map((n) => <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={n} title={n} onClick={() => onChange(empty && value === n ? undefined : n)} className="grid aspect-square place-items-center rounded-md outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-checked:bg-brand-soft aria-checked:text-brand"><Glyph name={n} className="size-5" /></button>)}</div></div>;
}
function Row({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label>{children(id)}</div>;
}
const Num = ({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) => <Row label={label}>{(id) => <Input id={id} type="number" value={Math.round(value)} onChange={(e) => e.target.value !== '' && onChange(Number(e.target.value))} className="tabular-nums" />}</Row>;

interface Props { content: SlideContent; element?: SlideElement; onContent: (patch: Partial<SlideContent>) => void; onChange: (patch: Partial<SlideElement>) => void; onOrder: (up: boolean) => void; onCopy: () => void; onDelete: () => void }
export function Inspector({ content, element: e, onContent, onChange, onOrder, onCopy, onDelete }: Props) {
  const t = useT();
  if (!e)
    return (
      <div className="space-y-4 p-4 text-sm">
        <Pick label={t('Background')} value={content.background} names={GROUND_NAMES} onChange={(background) => onContent({ background })} />
        <p className="text-muted-foreground">{t('Click something on the slide to change it.')}</p>
      </div>
    );
  const set = (patch: object) => onChange(patch as Partial<SlideElement>);
  return (
    <div className="space-y-4 p-4 text-sm">
      {e.type === 'text' && <Row label={t('Text')}>{(id) => <Textarea id={id} rows={5} value={e.text} onChange={(x) => set({ text: x.target.value })} />}</Row>}
      {e.type === 'formula' && <Row label={t('Formula (LaTeX)')}>{(id) => <Textarea id={id} dir="ltr" rows={3} value={e.tex} onChange={(x) => set({ tex: x.target.value })} className="font-mono" />}</Row>}
      {(e.type === 'text' || e.type === 'formula') && <Num label={t('Size')} value={e.size} onChange={(v) => set({ size: Math.min(120, Math.max(8, v)) })} />}
      {e.type === 'text' && (
        <div className="flex flex-wrap gap-3">
          <ToggleGroup type="single" size="sm" variant="outline" value={e.align ?? 'left'} onValueChange={(v) => v && set({ align: v })} aria-label={t('Align')}>{(['left', 'center', 'right'] as const).map((a) => <ToggleGroupItem key={a} value={a}>{t(a === 'left' ? 'Left' : a === 'center' ? 'Centre' : 'Right side')}</ToggleGroupItem>)}</ToggleGroup>
          <Label className="font-normal"><Switch checked={(e.weight ?? 400) >= 600} onCheckedChange={(v) => set({ weight: v ? 600 : 400 })} /> {t('Bold')}</Label>
        </div>
      )}
      {'tone' in e && (
        <div role="radiogroup" aria-label={t('Colour')} className="flex flex-wrap gap-2">{TONES.map((c) => <button key={c.id} type="button" role="radio" aria-checked={(e.tone ?? 'ink') === c.id} aria-label={t(c.name)} title={t(c.name)} onClick={() => set({ tone: c.id })} className={`size-7 rounded-full border outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring aria-checked:ring-2 aria-checked:ring-brand ${c.className}`} />)}</div>
      )}
      {e.type === 'card' && <>
        <Row label={t('Title')}>{(id) => <Input id={id} value={e.title ?? ''} onChange={(x) => set({ title: x.target.value || undefined })} />}</Row>
        <Row label={t('Text')}>{(id) => <Textarea id={id} rows={3} value={e.text ?? ''} onChange={(x) => set({ text: x.target.value || undefined })} />}</Row>
        <div className="grid grid-cols-2 gap-2"><Row label={t('Big number or word')}>{(id) => <Input id={id} value={e.big ?? ''} onChange={(x) => set({ big: x.target.value || undefined })} />}</Row><Row label={t('Badge')}>{(id) => <Input id={id} maxLength={4} value={e.badge ?? ''} onChange={(x) => set({ badge: x.target.value || undefined })} />}</Row></div>
        <Pick label={t('Style')} value={e.look} names={LOOK_NAMES} onChange={(look) => set({ look })} />
        <Label className="font-normal"><Switch checked={!!e.row} onCheckedChange={(row) => set({ row })} /> {t('Icon next to the words')}</Label>
        <Icons value={e.icon} empty onChange={(icon) => set({ icon })} />
      </>}
      {e.type === 'icon' && <><Icons value={e.name} onChange={(name) => set({ name })} /><Pick label={t('Behind the icon')} value={e.plate ?? 'none'} names={{ none: 'Nothing', soft: 'Soft', solid: 'Full colour' }} onChange={(plate) => set({ plate })} /></>}
      {e.type === 'line' && <>
        <Label className="font-normal"><Switch checked={e.arrow} onCheckedChange={(arrow) => set({ arrow })} /> {t('Arrow at the end')}</Label>
        <Label className="font-normal"><Switch checked={!!e.both} onCheckedChange={(both) => set({ both })} /> {t('Arrow at the start')}</Label>
        <Label className="font-normal"><Switch checked={!!e.dash} onCheckedChange={(dash) => set({ dash })} /> {t('Dotted')}</Label>
        <Pick label={t('Direction')} value={e.start ?? 'tl'} names={{ tl: 'Down to the right', bl: 'Up to the right', tr: 'Down to the left', br: 'Up to the left' }} onChange={(start) => set({ start })} />
        <Pick label={t('Curve')} value={String(e.bend ?? 0) as '0'} names={{ '-0.35': 'Bent down', '0': 'Straight', '0.35': 'Bent up' } as Record<string, string>} onChange={(v) => set({ bend: Number(v) })} />
      </>}
      {e.type === 'shape' && <Pick label={t('Shape')} value={e.shape} names={SHAPE_NAMES} onChange={(shape) => set({ shape })} />}
      {e.type === 'shape' && <Label className="font-normal"><Switch checked={e.filled} onCheckedChange={(filled) => set({ filled })} /> {t('Filled')}</Label>}
      {e.type === 'image' && <Row label={t('Describe the picture')}>{(id) => <Textarea id={id} rows={2} value={e.alt} onChange={(x) => set({ alt: x.target.value })} />}</Row>}
      {e.type === 'image' && e.source && <div className="rounded-lg bg-muted p-3"><p className="font-medium">{t('Picture source')}</p><a href={e.source.url} target="_blank" rel="noreferrer" className="mt-1 block break-all text-brand underline underline-offset-4">{e.source.title}</a></div>}
      {(e.type === 'video' || e.type === 'audio') && <><Row label={t('Title')}>{(id) => <Input id={id} value={e.title} onChange={(x) => set({ title: x.target.value })} />}</Row><Row label={t('Link to the file (https)')}>{(id) => <Input id={id} dir="ltr" value={e.src} onChange={(x) => set({ src: x.target.value })} />}</Row></>}
      {e.type === 'table' && <Row label={t('One row per line, cells split by |')}>{(id) => <Textarea id={id} rows={6} defaultValue={e.rows.map((r) => r.join(' | ')).join('\n')} onChange={(x) => set({ rows: x.target.value.split('\n').filter((l) => l.trim()).map((l) => l.split('|').map((c) => c.trim())) })} />}</Row>}
      {e.type === 'chart' && <>
        <ToggleGroup type="single" size="sm" variant="outline" value={e.chart} onValueChange={(v) => v && set({ chart: v })} aria-label={t('Kind of chart')}><ToggleGroupItem value="bar">{t('Bars')}</ToggleGroupItem><ToggleGroupItem value="line">{t('Line')}</ToggleGroupItem></ToggleGroup>
        <Row label={t('One bar per line: name, number')}>{(id) => <Textarea id={id} rows={5} defaultValue={e.data.map((d) => `${d.name}, ${d.value}`).join('\n')} onChange={(x) => set({ data: x.target.value.split('\n').map((l) => l.split(',')).filter((p) => p.length > 1 && Number.isFinite(Number(p[1]))).map((p) => ({ name: p[0].trim(), value: Number(p[1]) })) })} />}</Row>
      </>}
      {(e.type === 'code' || e.type === 'diagram') && <Row label={e.type === 'code' ? t('Code') : t('Diagram (Mermaid)')}>{(id) => <Textarea id={id} dir="ltr" rows={8} value={e.type === 'code' ? e.code : e.source} onChange={(x) => set(e.type === 'code' ? { code: x.target.value } : { source: x.target.value })} className="font-mono text-xs" />}</Row>}
      <div className="grid grid-cols-2 gap-2"><Num label="X" value={e.x} onChange={(x) => set({ x })} /><Num label="Y" value={e.y} onChange={(y) => set({ y })} /><Num label={t('Width')} value={e.w} onChange={(w) => set({ w: Math.max(4, w) })} /><Num label={t('Height')} value={e.h} onChange={(h) => set({ h: Math.max(e.type === 'line' ? 0 : 4, h) })} /></div>
      <div className="flex gap-1 border-t pt-3">
        <Button variant="ghost" size="icon-sm" onClick={() => onOrder(true)} aria-label={t('Bring forward')} title={t('Bring forward')}><ArrowUpIcon /></Button>
        <Button variant="ghost" size="icon-sm" onClick={() => onOrder(false)} aria-label={t('Send back')} title={t('Send back')}><ArrowDownIcon /></Button>
        <Button variant="ghost" size="icon-sm" onClick={onCopy} aria-label={t('Copy')} title={t('Copy')}><CopyIcon /></Button>
        <Button variant="ghost" size="icon-sm" onClick={onDelete} aria-label={t('Delete')} title={t('Delete')} className="ms-auto text-destructive"><Trash2Icon /></Button>
      </div>
    </div>
  );
}
