import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { Providers } from '@/components/app/providers';
import { APP_NAME } from '@/lib/config';
import { BOOT_SCRIPT } from '@/stores/settings.boot';

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: 'Lessons on any subject that talk to you, and a tutor that finds your first wrong step.',
  applicationName: APP_NAME,
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon-192.png' },
  appleWebApp: { capable: true, title: APP_NAME },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f7f9ff' }, { media: '(prefers-color-scheme: dark)', color: '#0f1434' }],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} /></head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
