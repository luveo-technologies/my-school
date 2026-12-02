'use client';
import { Button } from '@/components/ui/button';
import { useT } from '@/lib/i18n';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="max-w-md space-y-4"><h1 className="text-2xl font-semibold">{t('Something went wrong on this page')}</h1><p className="text-muted-foreground">{t('Your lessons and formulas are safe on this device.')}</p><p className="font-mono text-xs break-words text-muted-foreground">{error.message}</p><Button onClick={reset}>{t('Try again')}</Button></div>
    </main>
  );
}
