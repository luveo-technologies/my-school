'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { SearchIcon, SettingsIcon } from 'lucide-react';
import { cn } from 'cn';
import { Kbd } from '@/components/ui/kbd';
import { APP_NAME } from '@/lib/config';
import { useT } from '@/lib/i18n';
import { toneVar, type Tone } from '@/lib/tone';
import { useUi } from '@/stores/ui';
import { Logo } from './logo';
import { MODES, PLACES } from './nav';
import { TopControls } from './top-controls';

const here = (path: string, href: string) => (href === '/' ? path === '/' || path.startsWith('/generation') : path.startsWith(href));

function RailLink({ href, label, tone, children }: { href: string; label: string; tone: Tone; children: ReactNode }) {
  const path = usePathname();
  return (
    <Link href={href} aria-current={here(path, href) ? 'page' : undefined} style={toneVar(tone)} className="group flex w-full flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-center text-[11px] leading-tight font-medium text-foreground/75 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:text-foreground">
      <span className="grid h-9 w-14 place-items-center rounded-full text-(--tone) transition-colors group-hover:bg-white/10 group-aria-[current=page]:bg-(--tone) group-aria-[current=page]:text-tile-ink [&>svg]:size-5">{children}</span>
      {label}
    </Link>
  );
}
/** The side menu. It is dark in both themes, so the colours of the places stand out. */
export function Rail() {
  const t = useT();
  return (
    <div className="dark sticky top-0 z-40 flex h-dvh w-23 shrink-0 flex-col items-center gap-1 overflow-y-auto scroll-thin bg-night px-2 py-3 text-foreground max-md:hidden">
      <Link href="/" aria-label={APP_NAME} title={APP_NAME} className="mb-2 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"><Logo className="size-10" /></Link>
      <nav aria-label={t('Main')} className="flex w-full flex-1 flex-col gap-1">
        {PLACES.map((m) => <RailLink key={m.href} href={m.href} label={t(m.label)} tone={m.tone}><m.icon aria-hidden /></RailLink>)}
        <span className="flex-1" />
        <RailLink href="/settings" label={t('Settings')} tone="iris"><SettingsIcon aria-hidden /></RailLink>
      </nav>
    </div>
  );
}
export function AppHeader() {
  const t = useT();
  return (
    <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
        <Link href="/" className="flex min-h-11 w-fit items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden">
          <Logo className="size-8" /> <span className="text-lg font-bold tracking-tight max-[380px]:sr-only">{APP_NAME}</span>
        </Link>
        <button type="button" onClick={() => useUi.setState({ palette: true })} className="flex h-9 w-64 items-center gap-2.5 rounded-full border bg-card ps-3.5 pe-2 text-sm text-muted-foreground outline-none hover:border-brand/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:hidden"><SearchIcon className="size-4 shrink-0" /><span className="min-w-0 flex-1 truncate text-start">{t('Search and commands')}</span><Kbd className="max-lg:hidden">Ctrl K</Kbd></button>
        <TopControls />
      </div>
    </header>
  );
}
/** Phones get the same places as a bar under the thumb. */
export function BottomNav() {
  const t = useT();
  const path = usePathname();
  return (
    <nav aria-label={t('Main')} className="dark fixed inset-x-0 bottom-0 z-30 bg-night text-foreground safe-bottom md:hidden">
      <ul className="grid grid-cols-5">
        {MODES.map((m) => (
          <li key={m.href} style={toneVar(m.tone)}>
            <Link href={m.href} aria-current={here(path, m.href) ? 'page' : undefined} className="group flex h-16 flex-col items-center gap-0.5 px-1 pt-1.5 text-center text-[11px] leading-tight font-medium text-foreground/75 outline-none focus-visible:bg-white/10 aria-[current=page]:text-foreground">
              <span className="grid h-7 w-13 place-items-center rounded-full text-(--tone) group-aria-[current=page]:bg-(--tone) group-aria-[current=page]:text-tile-ink"><m.icon className="size-5" aria-hidden /></span> {t(m.label)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
/** The coloured top of a page: a solid cover with the lines of squared paper showing through. */
export function Cover({ tone, title, note, children, className }: { tone: Tone; title: string; note?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <header style={toneVar(tone)} className={cn('cover-glow space-y-1.5 rounded-3xl bg-(--tone) p-5 text-tile-ink sm:p-7', className)}>
      {children}
      <h1 className="text-2xl font-bold tracking-tight sm:text-[32px] sm:leading-tight">{title}</h1>
      {note && <p className="max-w-2xl text-tile-ink/85">{note}</p>}
    </header>
  );
}
