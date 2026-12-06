import type { Metadata } from 'next';
import { MakingRoute } from '@/components/making/making';

export const metadata: Metadata = { title: 'Making your lesson' };
export default function Page() {
  return <MakingRoute />;
}
