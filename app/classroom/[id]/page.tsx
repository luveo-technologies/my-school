import type { Metadata } from 'next';
import { ClassroomRoute } from '@/components/classroom/classroom';

export const metadata: Metadata = { title: 'Classroom' };
export default function Page() {
  return <ClassroomRoute />;
}
