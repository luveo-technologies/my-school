import type { ReactNode } from 'react';
import { AppHeader, BottomNav, Rail } from '@/components/app/header';

export default function MainLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <Rail />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader />
        <main className="flex-1 max-md:pb-20">{children}</main>
        <BottomNav />
      </div>
    </div>
  );
}
