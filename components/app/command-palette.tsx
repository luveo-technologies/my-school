'use client';
import { useRouter } from 'next/navigation';
import { BookOpenIcon, CalculatorIcon, FlaskConicalIcon, GraduationCapIcon, LanguagesIcon, MoonIcon, SettingsIcon, SunIcon, ZapIcon } from 'lucide-react';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut } from '@/components/ui/command';
import { useDark } from '@/lib/hooks';
import { LANGUAGES, useT } from '@/lib/i18n';
import { useLibrary } from '@/stores/library';
import { useSettings } from '@/stores/settings';
import { useUi } from '@/stores/ui';
import { PLACES } from './nav';

export function CommandPalette() {
  const t = useT();
  const router = useRouter();
  const open = useUi((s) => s.palette);
  const courses = useLibrary((s) => s.courses);
  const lite = useSettings((s) => s.lite);
  const dark = useDark();
  const run = (action: () => void) => () => {
    useUi.setState({ palette: false });
    action();
  };
  const set = useSettings.getState().set;
  return (
    <CommandDialog open={open} onOpenChange={(palette) => useUi.setState({ palette })} title={t('Search and commands')} description={t('Open a page, a lesson or a tool.')}>
      <CommandInput aria-label={t('Type a page, lesson or tool')} />
      <CommandList>
        <CommandEmpty>{t('Nothing found.')}</CommandEmpty>
        <CommandGroup heading={t('Go to')}>
          {PLACES.map((m) => <CommandItem key={m.href} onSelect={run(() => router.push(m.href))}><m.icon /> {t(m.label)}</CommandItem>)}
          <CommandItem onSelect={run(() => router.push('/teacher'))}><GraduationCapIcon /> {t('Teacher view')}</CommandItem>
          <CommandItem onSelect={run(() => router.push('/settings'))}><SettingsIcon /> {t('Settings')}</CommandItem>
        </CommandGroup>
        {courses.length > 0 && (
          <CommandGroup heading={t('Lessons')}>
            {courses.slice(0, 12).map((c) => <CommandItem key={c.id} value={`${c.title} ${c.id}`} onSelect={run(() => router.push(`/classroom/${c.id}`))}><BookOpenIcon /> {c.title}</CommandItem>)}
          </CommandGroup>
        )}
        <CommandSeparator />
        <CommandGroup heading={t('Tools')}>
          <CommandItem onSelect={run(() => useUi.setState({ calculator: true }))}><CalculatorIcon /> {t('Calculator')}</CommandItem>
          <CommandItem onSelect={run(() => set({ theme: dark ? 'light' : 'dark' }))}>{dark ? <SunIcon /> : <MoonIcon />} {dark ? t('Switch to light') : t('Switch to dark')}</CommandItem>
          <CommandItem onSelect={run(() => set({ lite: !lite }))}><ZapIcon /> {lite ? t('Turn Lite Mode off') : t('Turn Lite Mode on')}</CommandItem>
          {LANGUAGES.map((l) => <CommandItem key={l.id} value={`language ${l.name} ${l.id}`} onSelect={run(() => set({ locale: l.id }))}><LanguagesIcon /> {l.name}</CommandItem>)}
          <CommandItem onSelect={run(() => useUi.setState({ research: true }))}><FlaskConicalIcon /> {t('Research Mode')} <CommandShortcut>Ctrl Shift R</CommandShortcut></CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
