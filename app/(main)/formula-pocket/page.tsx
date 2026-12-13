import type { Metadata } from 'next';
import { Pocket } from '@/components/pocket/pocket';

export const metadata: Metadata = { title: 'Formula Pocket' };
export default function Page() {
  return <Pocket />;
}
