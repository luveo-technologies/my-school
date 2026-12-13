'use client';
import { GlobeIcon } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { hostOf } from '@/lib/ai/web';

/** The websites a lesson or an answer comes from. The name of the site stands first, so a student sees who says it. */
export function Websites({ list, name = 'Websites used' }: { list?: { title: string; url: string }[]; name?: string }) {
  const t = useT();
  if (!list?.length) return null;
  return (
    <section className="space-y-1 text-sm">
      <h3 className="flex items-center gap-1.5 font-semibold"><GlobeIcon className="size-4 text-brand" aria-hidden /> {t(name)}</h3>
      <ul>
        {list.map((s) => (
          <li key={s.url}>
            <a href={s.url} target="_blank" rel="noreferrer" title={s.title} className="flex min-h-8 items-center gap-2 rounded-md outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11">
              <span className="shrink-0 font-medium text-brand" dir="ltr">{hostOf(s.url)}</span>
              <span className="min-w-0 truncate text-muted-foreground"><bdi>{s.title}</bdi></span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
