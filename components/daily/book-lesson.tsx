'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlayIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { Book, Subject } from '@/types';
import { Button } from '@/components/ui/button';
import { useT } from '@/lib/i18n';
import { startBookLesson } from '@/lib/quests/textbooks';

export function BookLessonButton({ subject, book }: { subject: Subject; book: Book }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      const id = await startBookLesson(subject, book);
      router.push(`/generation-preview?run=${id}`);
    } catch (error) { toast.error(error instanceof Error ? error.message : t('The lesson could not be started.')); }
    finally { setBusy(false); }
  };
  return <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void start()}><PlayIcon /> {busy ? t('Starting') : t('Make a lesson from this book')}</Button>;
}
