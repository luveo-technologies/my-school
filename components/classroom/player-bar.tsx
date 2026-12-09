'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CalculatorIcon, FlagIcon, MaximizeIcon, MinimizeIcon, MousePointer2Icon, PauseIcon, PenToolIcon, PlayIcon, RotateCcwIcon, SkipBackIcon, SkipForwardIcon, Volume2Icon, VolumeXIcon } from 'lucide-react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useT } from '@/lib/i18n';
import { usePlayer } from '@/stores/player';
import { useSettings } from '@/stores/settings';
import { useUi } from '@/stores/ui';

function Tool({ label, keys, onClick, pressed, disabled, children, className }: { label: string; keys?: string; onClick: () => void; pressed?: boolean; disabled?: boolean; children: ReactNode; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" onClick={onClick} aria-label={label} aria-pressed={pressed} disabled={disabled} className={cn('aria-pressed:bg-brand-soft aria-pressed:text-brand', className)}>{children}</Button>
      </TooltipTrigger>
      <TooltipContent>{label}{keys && <kbd className="ms-2 font-mono opacity-70">{keys}</kbd>}</TooltipContent>
    </Tooltip>
  );
}
export function SoundMenu() {
  const t = useT();
  const { volume, rate, voiceOn, autoNext, set } = useSettings();
  return (
    <Popover>
      <PopoverTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={t('Sound and speed')}>{voiceOn && volume > 0 ? <Volume2Icon /> : <VolumeXIcon />}</Button></PopoverTrigger>
      <PopoverContent side="top" className="w-72 space-y-4">
        <div className="flex items-center justify-between"><Label htmlFor="voice-on">{t('Read aloud')}</Label><Switch id="voice-on" checked={voiceOn} onCheckedChange={(v) => set({ voiceOn: v })} /></div>
        <div className="space-y-2.5"><Label id="volume-label">{t('Volume')}</Label><Slider aria-labelledby="volume-label" value={[volume * 100]} max={100} step={5} disabled={!voiceOn} onValueChange={([v]) => set({ volume: v / 100 })} /></div>
        <div className="space-y-2.5"><Label id="speed-label">{t('Speed')}</Label>
          <ToggleGroup type="single" variant="outline" size="sm" aria-labelledby="speed-label" value={String(rate)} onValueChange={(v) => v && set({ rate: Number(v) })} className="w-full">{['0.75', '1', '1.25', '1.5'].map((v) => <ToggleGroupItem key={v} value={v} className="flex-1 tabular-nums">{v}×</ToggleGroupItem>)}</ToggleGroup>
        </div>
        <div className="flex items-center justify-between"><Label htmlFor="auto-next">{t('Go to the next page by itself')}</Label><Switch id="auto-next" checked={autoNext} onCheckedChange={(v) => set({ autoNext: v })} /></div>
        <Button variant="link" className="h-auto p-0" asChild><Link href="/settings#class">{t('Choose other voices')}</Link></Button>
      </PopoverContent>
    </Popover>
  );
}

interface Props { total: number; steps: number; pointer: boolean; onPointer: () => void; full: boolean; onFull: () => void; canPlay: boolean; slide: boolean; className?: string }
export function PlayerBar({ total, steps, pointer, onPointer, full, onFull, canPlay, slide, className }: Props) {
  const t = useT();
  const { index, step, status, toggle, goTo, toggleBoard, boardOpen, finish } = usePlayer();
  const exam = useSettings((s) => s.examMode);
  const last = index >= total - 1;
  return (
    <div className={cn('flex items-center gap-0.5 dark rounded-full bg-night p-1.5 text-foreground shadow-lg ring-1 shadow-night/20 ring-white/12', className)} role="toolbar" aria-label={t('Lesson controls')}>
      <SoundMenu />
      <Tool label={t('Previous page')} keys="←" onClick={() => goTo(index - 1)} disabled={index === 0}><SkipBackIcon className="rtl:rotate-180" /></Tool>
      <Button size="icon" className="mx-0.5 rounded-full bg-sun text-tile-ink hover:bg-sun/85" onClick={toggle} disabled={!canPlay} aria-label={status === 'playing' ? t('Pause') : status === 'ended' ? t('Play again') : t('Play')}>
        {status === 'playing' ? <PauseIcon className="fill-current" /> : status === 'ended' ? <RotateCcwIcon /> : <PlayIcon className="fill-current" />}
      </Button>
      {last ? <Button size="sm" className="rounded-full max-sm:min-w-11" onClick={finish} aria-label={t('Finish lesson')}><FlagIcon /> <span className="max-sm:hidden">{t('Finish lesson')}</span></Button> : <Tool label={t('Next page')} keys="→" onClick={() => goTo(index + 1)}><SkipForwardIcon className="rtl:rotate-180" /></Tool>}
      <span dir="ltr" className="px-1.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums">{index + 1} / {total}</span>
      {steps > 0 && <span className="h-1 w-14 overflow-hidden rounded-full bg-muted max-lg:hidden" aria-hidden><span className="block h-full bg-sun transition-[width]" style={{ width: `${Math.min(100, (step / steps) * 100)}%` }} /></span>}
      <span className="mx-1 h-5 w-px bg-border max-md:hidden" aria-hidden />
      <Tool label={t('Whiteboard')} keys="W" onClick={toggleBoard} pressed={boardOpen} disabled={!slide}><PenToolIcon /></Tool>
      <Tool label={t('Pointer: click any part to light it up')} onClick={onPointer} pressed={pointer} disabled={!slide} className="max-md:hidden"><MousePointer2Icon /></Tool>
      <Tool label={exam ? t('Calculator is off in Exam mode') : t('Calculator')} onClick={() => useUi.setState((s) => ({ calculator: !s.calculator }))} className="max-md:hidden"><CalculatorIcon /></Tool>
      <Tool label={full ? t('Leave full screen') : t('Full screen')} keys="F11" onClick={onFull} className="max-md:hidden">{full ? <MinimizeIcon /> : <MaximizeIcon />}</Tool>
    </div>
  );
}
