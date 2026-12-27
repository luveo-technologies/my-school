'use client';
import { GlobeIcon } from 'lucide-react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/lib/i18n';

/** The same opt-in web search in every chat surface. */
export function WebSearchButton({ value, onChange, busy = false, disabled = false, className }: { value: boolean; onChange: (value: boolean) => void; busy?: boolean; disabled?: boolean; className?: string }) {
  const t = useT();
  return (
    <Button type="button" size="sm" variant="ghost" aria-pressed={value} aria-label={busy ? t('Searching the web') : t('Web search')} title={t('Search the web first')} disabled={disabled || busy} onClick={() => onChange(!value)} className={cn('h-9 rounded-full text-muted-foreground aria-pressed:bg-brand-soft aria-pressed:text-brand', className)}>
      {busy ? <Spinner className="size-4" /> : <GlobeIcon />}
      <span className="max-sm:sr-only">{busy ? t('Searching the web') : t('Web search')}</span>
    </Button>
  );
}
