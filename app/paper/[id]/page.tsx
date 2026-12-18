import type { Metadata } from 'next';
import { PaperRoute } from '@/components/paper/paper-page';

export const metadata: Metadata = { title: 'Model paper' };
export default function Page() {
  return <PaperRoute />;
}
