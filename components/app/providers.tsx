'use client';
import dynamic from 'next/dynamic';
import { useEffect, type ReactNode } from 'react';
import { Direction } from 'radix-ui';
import { MotionConfig } from 'motion/react';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useDark } from '@/lib/hooks';
import { useServer } from '@/lib/api';
import { loadWords } from '@/lib/i18n';
import { sortOldKeys } from '@/lib/storage/secrets';
import { startSync } from '@/lib/storage/sync';
import { useLearning } from '@/stores/learning';
import { useLibrary } from '@/stores/library';
import { DIRECTION, useSettings } from '@/stores/settings';
import { useUi } from '@/stores/ui';
import { useStudy } from '@/stores/study';
import { AccessDialog } from './access-dialog';

/** Loaded only when first opened, to keep the first page small. */
const CommandPalette = dynamic(() => import('./command-palette').then((m) => m.CommandPalette));
const ResearchDialog = dynamic(() => import('./research-dialog').then((m) => m.ResearchDialog));
const Calculator = dynamic(() => import('@/components/maths/calculator').then((m) => m.Calculator));
const PocketSheet = dynamic(() => import('./pocket-sheet').then((m) => m.PocketSheet));

/** Daily quests and papers are a part of the app that many pages never need. */
const loadDaily = async () => { const [d, p] = await Promise.all([import('@/stores/daily'), import('@/stores/papers')]); await Promise.all([d.useDaily.getState().load(true), p.usePapers.getState().load(true)]); await d.useDaily.getState().plan(); };

export function Providers({ children }: { children: ReactNode }) {
  const locale = useSettings((s) => s.locale);
  const lite = useSettings((s) => s.lite);
  const dark = useDark();
  const { palette, research, calculator, pocket } = useUi();
  const { lang, dir } = DIRECTION[locale];

  useEffect(() => {
    void useSettings.persist.rehydrate();
    sortOldKeys(useSettings.getState().services);
    void useLibrary.getState().load();
    void useLearning.getState().load();
    void useServer.getState().load();
    const stopSync = startSync(async () => { await Promise.all([useLibrary.getState().load(true), useLearning.getState().load(), useStudy.getState().load(true), loadDaily()]); });
    const online = () => useUi.setState({ online: navigator.onLine });
    const keys = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'k') { e.preventDefault(); useUi.setState((s) => ({ palette: !s.palette })); }
      if (key === 'r' && e.shiftKey) { e.preventDefault(); useUi.setState({ research: true }); }
    };
    online();
    addEventListener('online', online);
    addEventListener('offline', online);
    addEventListener('keydown', keys);
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') navigator.serviceWorker.register(`/sw.js?v=${process.env.BUILD}`).catch(() => {});
    return () => {
      stopSync();
      removeEventListener('online', online);
      removeEventListener('offline', online);
      removeEventListener('keydown', keys);
    };
  }, []);

  useEffect(() => { void loadWords(locale); }, [locale]);
  useEffect(() => {
    if (!useSettings.persist.hasHydrated()) return;
    const root = document.documentElement;
    root.lang = lang;
    root.dir = dir;
    root.classList.toggle('dark', dark);
    root.classList.toggle('lite', lite);
  }, [lang, dir, dark, lite]);

  return (
    <Direction.Provider dir={dir}>
      <MotionConfig reducedMotion={lite ? 'always' : 'user'}>
        <TooltipProvider delayDuration={300}>
          {children}
          {palette && <CommandPalette />}
          {research && <ResearchDialog />}
          {calculator && <Calculator />}
          {pocket && <PocketSheet />}
          <AccessDialog />
          <Toaster />
        </TooltipProvider>
      </MotionConfig>
    </Direction.Provider>
  );
}
