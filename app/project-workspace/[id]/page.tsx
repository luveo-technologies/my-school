import type { Metadata } from 'next';
import { ProjectRoute } from '@/components/project/workspace';

export const metadata: Metadata = { title: 'Project' };
export default function Page() {
  return <ProjectRoute />;
}
