'use client';
import { ExternalLinkIcon } from 'lucide-react';
import type { ExistingPaper } from '@/types';
import { existingPaperDetails } from '@/lib/papers/existing';
import { useT } from '@/lib/i18n';

export function ExistingPaperList({ papers }: { papers: ExistingPaper[] }) {
  const t = useT();
  if (!papers.length) return null;
  return <section className="space-y-3 border-t pt-5"><h2 className="font-bold">{t('Official and past papers')}</h2><ul className="space-y-3">{papers.map((paper) => <li key={paper.id} className="rounded-2xl bg-muted p-4"><a href={paper.url} target="_blank" rel="noreferrer" className="bidi inline-flex items-start gap-2 font-semibold text-brand underline underline-offset-4">{paper.title}<ExternalLinkIcon className="mt-1 size-4 shrink-0" /></a><p className="mt-1 text-sm text-muted-foreground">{existingPaperDetails(paper)}</p><p className="mt-1 text-xs text-muted-foreground">{paper.source === 'official-catalog' ? t('Official Department catalog') : t('Student-supplied link')}</p></li>)}</ul></section>;
}
