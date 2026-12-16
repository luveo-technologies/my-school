import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Daily } from '@/components/daily/daily';

export const metadata: Metadata = { title: 'Daily quests and papers' };
export default function Page() {
  return <Suspense><Daily /></Suspense>;
}
