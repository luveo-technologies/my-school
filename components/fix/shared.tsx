'use client';
import type { ReactNode } from 'react';
import { InfoIcon } from 'lucide-react';
import { useServer } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useSettings } from '@/stores/settings';

/** Says plainly who made the answer below. */
export function MadeBy({ engine, warning }: { engine: 'built-in' | 'model'; warning?: string }) {
  const t = useT();
  const own = useSettings((s) => s.services.text);
  const server = useServer((s) => s.status?.text?.model);
  return (
    <p className="flex items-start gap-2 text-xs text-muted-foreground">
      <InfoIcon className="mt-0.5 size-3.5 shrink-0" />
      <span>{engine === 'model' ? t('Written by {model}. AI can be wrong, so look at the badge.', { model: (own.provider !== 'server' && own.model) || server || 'AI' }) : t('Worked out by the maths engine in this app, not by AI.')}{warning && ` ${t(warning)}`}</span>
    </p>
  );
}
export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return <section className="space-y-3"><div className="flex flex-wrap items-center gap-3"><h2 className="text-lg font-semibold">{title}</h2>{aside}</div>{children}</section>;
}
