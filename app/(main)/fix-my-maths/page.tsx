import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FixMyMaths } from '@/components/fix/fix';

export const metadata: Metadata = { title: 'Fix My Work' };
export default function Page() {
  return <Suspense><FixMyMaths /></Suspense>;
}
