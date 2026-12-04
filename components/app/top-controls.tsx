'use client';
import Link from 'next/link';
import { CalculatorIcon, CheckIcon, FlaskConicalIcon, LanguagesIcon, MoonIcon, SearchIcon, SettingsIcon, SunIcon, WifiOffIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useDark } from '@/lib/hooks';
import { LANGUAGES, useT } from '@/lib/i18n';
import { useSettings } from '@/stores/settings';
import { useUi } from '@/stores/ui';

export function LanguageMenu({ compact, className }: { compact?: boolean; className?: string }) {
  const t = useT();
  const locale = useSettings((s) => s.locale);
  const now = LANGUAGES.find((l) => l.id === locale)!;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={compact ? 'outline' : 'ghost'} size="sm" className={className} aria-label={`${t('Language')}: ${now.name}`}>
          <LanguagesIcon /> <span suppressHydrationWarning>{now.short}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {LANGUAGES.map((l) => (
          <DropdownMenuItem key={l.id} onSelect={() => useSettings.getState().set({ locale: l.id })} className="items-start gap-2.5 py-2">
            <CheckIcon className={locale === l.id ? 'mt-0.5 text-brand' : 'mt-0.5 opacity-0'} />
            <span className="grid"><span className="font-medium">{l.name}</span><span className="text-xs text-muted-foreground">{l.note}</span></span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
export function ThemeButton() {
  const t = useT();
  const dark = useDark();
  const label = dark ? t('Switch to light') : t('Switch to dark');
  return (
    <Button variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={() => useSettings.getState().set({ theme: dark ? 'light' : 'dark' })}>
      {dark ? <SunIcon /> : <MoonIcon />}
    </Button>
  );
}
export function CalculatorButton() {
  const t = useT();
  const exam = useSettings((s) => s.examMode);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={t('Calculator')} onClick={() => useUi.setState((s) => ({ calculator: !s.calculator }))}><CalculatorIcon /></Button>
      </TooltipTrigger>
      <TooltipContent>{exam ? t('Calculator is off in Exam mode') : t('Calculator')}</TooltipContent>
    </Tooltip>
  );
}
export function TopControls() {
  const t = useT();
  const research = useSettings((s) => s.research);
  const online = useUi((s) => s.online);
  return (
    <div className="flex items-center gap-0.5">
      {!online && <span className="me-1 inline-flex items-center gap-1.5 rounded-full bg-warn-soft px-2.5 py-1 text-xs font-medium text-warn-text"><WifiOffIcon className="size-3.5" /> <span className="max-sm:sr-only">{t('Offline')}</span></span>}
      {research.on && (
        <Button variant="ghost" size="sm" onClick={() => useUi.setState({ research: true })} aria-label={t('Research Mode is on')}><FlaskConicalIcon className="text-project" /> <span className="tabular-nums">{research.code}</span></Button>
      )}
      <Button variant="ghost" size="icon-sm" className="max-sm:hidden md:hidden" onClick={() => useUi.setState({ palette: true })} aria-label={t('Search and commands')}><SearchIcon /></Button>
      <CalculatorButton />
      <LanguageMenu />
      <span className="max-sm:hidden"><ThemeButton /></span>
      <Button variant="ghost" size="icon-sm" className="md:hidden" asChild><Link href="/settings" aria-label={t('Settings')}><SettingsIcon /></Link></Button>
    </div>
  );
}
