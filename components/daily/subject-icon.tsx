import type { CSSProperties } from 'react';
import { AtomIcon, BookOpenTextIcon, CoinsIcon, DnaIcon, FlaskConicalIcon, GlobeIcon, HeartPulseIcon, LandmarkIcon, LaptopIcon, PaletteIcon, PenLineIcon, ScaleIcon, ShapesIcon, SigmaIcon, SproutIcon, SunIcon, TargetIcon, type LucideIcon } from 'lucide-react';
import { cn } from 'cn';
import { kindOf } from '@/lib/quests/subjects';

const ICONS: Record<string, LucideIcon> = { sigma: SigmaIcon, flask: FlaskConicalIcon, book: BookOpenTextIcon, pen: PenLineIcon, landmark: LandmarkIcon, sun: SunIcon, globe: GlobeIcon, scale: ScaleIcon, coins: CoinsIcon, laptop: LaptopIcon, heart: HeartPulseIcon, sprout: SproutIcon, palette: PaletteIcon, atom: AtomIcon, dna: DnaIcon, shapes: ShapesIcon };
export const iconOf = (kind: string): LucideIcon => (kind === 'weak' ? TargetIcon : ICONS[kindOf(kind).icon] ?? ShapesIcon);
export const paintOf = (kind: string) => (kind === 'weak' ? (['#ffc83d', '#d99a0b', '#4a3200'] as const) : kindOf(kind).paint);

/** The picture of a subject on its own colour. `thick` gives it the edge of a button that can be pressed. */
export function SubjectIcon({ kind, className, thick }: { kind: string; className?: string; thick?: boolean }) {
  const Icon = iconOf(kind);
  const [top, edge, sign] = paintOf(kind);
  return <span aria-hidden style={{ background: top, color: sign, '--edge': edge } as CSSProperties} className={cn('grid shrink-0 place-items-center rounded-2xl', thick && 'shadow-[0_5px_0_var(--edge)] transition-[translate,box-shadow] group-active:translate-y-1 group-active:shadow-[0_1px_0_var(--edge)]', className ?? 'size-11')}><Icon className="size-[52%]" strokeWidth={2.3} /></span>;
}
