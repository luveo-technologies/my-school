import type { Metadata } from 'next';
import { AppHeader, BottomNav, Rail } from '@/components/app/header';
import { StudyChat } from '@/components/study/study-chat';

export const metadata: Metadata = { title: 'Study chat' };
export default function Page() {
  return (
    <div className="flex h-dvh">
      <Rail />
      <div className="flex min-w-0 flex-1 flex-col max-md:pb-16">
        <AppHeader />
        <main className="min-h-0 flex-1"><StudyChat /></main>
        <BottomNav />
      </div>
    </div>
  );
}
