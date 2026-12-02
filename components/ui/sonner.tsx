'use client';

import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from 'lucide-react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { DIRECTION, useSettings } from '@/stores/settings';

/** Follows the app's own theme and direction, not next-themes. */
function Toaster(props: ToasterProps) {
  const theme = useSettings((s) => s.theme);
  const dir = useSettings((s) => DIRECTION[s.locale].dir);
  return (
    <Sonner
      theme={theme}
      dir={dir}
      className="toaster group"
      position="top-center"
      offset={{ top: 64 }}
      mobileOffset={{ top: 64 }}
      icons={{
        success: <CircleCheckIcon className="size-4 text-good-text" />,
        info: <InfoIcon className="size-4 text-brand" />,
        warning: <TriangleAlertIcon className="size-4 text-warn-text" />,
        error: <OctagonXIcon className="size-4 text-destructive" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          fontFamily: 'inherit',
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
        } as React.CSSProperties
      }
      {...props}
    />
  );
}

export { Toaster };
