'use client';
import { BadgeCheckIcon, CircleDashedIcon, TriangleAlertIcon } from 'lucide-react';
import { cn } from 'cn';
import type { Verification } from '@/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useT } from '@/lib/i18n';

const LOOK = {
  verified: { icon: BadgeCheckIcon, label: 'Verified', tone: 'bg-good-soft text-good-text' },
  check: { icon: TriangleAlertIcon, label: 'Check this', tone: 'bg-warn-soft text-warn-text' },
  unchecked: { icon: CircleDashedIcon, label: 'Not checked', tone: 'bg-muted text-muted-foreground' },
} as const;

/** Says whether the app worked the answer out on its own. Amber shows both values. */
export function VerifyBadge({ value, className }: { value: Verification; className?: string }) {
  const t = useT();
  const { icon: Icon, label, tone } = LOOK[value.status];
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-2', className)}>
      <Popover>
        <PopoverTrigger className={cn('inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11 max-md:px-3.5', tone)}>
          <Icon className="size-3.5" aria-hidden /> {t(label)}
        </PopoverTrigger>
        <PopoverContent className="w-72 space-y-2 text-sm">
          <p>{t(value.detail)}</p>
          {value.computed && <p className="text-muted-foreground">{t('The app got')}: <span dir="ltr" className="font-mono text-foreground">{value.computed}</span></p>}
        </PopoverContent>
      </Popover>
      {value.status === 'check' && (
        <span dir="ltr" className="text-xs text-warn-text">
          {t('Shown')}: <span className="font-mono">{value.claimed}</span> · {t('The app got')}: <span className="font-mono">{value.computed}</span>
        </span>
      )}
    </span>
  );
}
