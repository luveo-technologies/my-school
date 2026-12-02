'use client';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useT } from '@/lib/i18n';

export default function NotFound() {
  const t = useT();
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="space-y-4"><h1 className="text-2xl font-semibold">{t('This page does not exist')}</h1><p className="text-muted-foreground">{t('The link may be old or typed wrongly.')}</p><Button asChild><Link href="/">{t('Go to your lessons')}</Link></Button></div>
    </main>
  );
}
