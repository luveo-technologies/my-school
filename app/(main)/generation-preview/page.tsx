import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Preview } from '@/components/generate/preview';

export const metadata: Metadata = { title: 'Making your lesson' };
export default function Page() {
  return <Suspense><Preview /></Suspense>;
}
