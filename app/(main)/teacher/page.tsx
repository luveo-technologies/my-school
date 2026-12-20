import type { Metadata } from 'next';
import { Teacher } from '@/components/teacher/teacher';

export const metadata: Metadata = { title: 'Teacher view' };
export default function Page() {
  return <Teacher />;
}
