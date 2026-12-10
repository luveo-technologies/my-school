'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { HammerIcon, MoreHorizontalIcon, PlusIcon, StarIcon, Trash2Icon, TrophyIcon } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from 'cn';
import type { PblStage, Project, QuestStyle } from '@/types';
import { Cover } from '@/components/app/header';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { planOf } from '@/lib/content/projects';
import { useT } from '@/lib/i18n';
import { LENGTHS, STYLES } from '@/lib/project/quest';
import { db } from '@/lib/storage/db';
import { useSync } from '@/lib/storage/sync';
import { toneVar, type Tone } from '@/lib/tone';
import { useLibrary } from '@/stores/library';
import { CreateProject } from './create-dialog';

const TONE: Record<QuestStyle, Tone> = { challenge: 'iris', experiment: 'mint', model: 'coral', survey: 'sky', story: 'sun', design: 'coral', teach: 'mint' };
const STEPS: [PblStage, string][] = [['discover', 'Discover'], ['plan', 'Plan'], ['build', 'Build'], ['check', 'Check'], ['reflect', 'Reflect']];

export function ProjectList() {
  const t = useT();
  const router = useRouter();
  const lessonId = useSearchParams().get('lesson') ?? undefined;
  const ready = useLibrary((s) => s.ready);
  const synced = useSync((s) => s.savedAt);
  const [mine, setMine] = useState<Project[] | null>(null);
  const [making, setMaking] = useState(!!lessonId);
  useEffect(() => { void db.projects.orderBy('updatedAt').reverse().toArray().then(setMine); }, [synced]);
  const close = () => { setMaking(false); if (lessonId) router.replace('/pbl-v3'); };
  const remove = async (p: Project) => {
    await db.projects.delete(p.id);
    setMine((m) => m && m.filter((x) => x.id !== p.id));
    toast(t('“{title}” deleted', { title: t(p.title) }), { action: { label: t('Undo'), onClick: () => void db.projects.put(p).then(() => setMine((m) => m && [p, ...m])) } });
  };
  return (
    <div className="mx-auto w-full max-w-5xl space-y-8 px-3 pb-10 sm:px-6">
      <Cover tone="mint" title={t('Projects')} note={t('Do something real with what you learned. Every project is a path of levels.')} />
      <Button size="lg" onClick={() => setMaking(true)} disabled={!ready}><PlusIcon /> {t('Create new project')}</Button>
      {mine === null ? <Skeleton className="h-24 rounded-2xl" /> : mine.length ? (
        <section aria-labelledby="mine" className="space-y-3">
          <h2 id="mine" className="text-xl font-bold tracking-tight">{t('Your projects')}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((p) => {
              const quest = planOf(p).quest;
              // Projects from before the levels have five steps and code.
              const of = quest?.levels.length ?? STEPS.length;
              const got = p.finishedAt ? of : quest ? Object.keys(p.quest?.levels ?? {}).length : STEPS.findIndex(([id]) => id === p.stage);
              const stars = Object.values(p.quest?.levels ?? {}).reduce((n, l) => n + l.stars, 0);
              return (
                <li key={p.id} style={toneVar(quest ? TONE[quest.style] : 'sky')} className="relative flex flex-col gap-4 rounded-3xl border bg-card p-5 transition-colors has-[button:first-child:hover]:border-(--tone)">
                  <button type="button" onClick={() => router.push(`/project-workspace/${p.id}`)} className="flex flex-1 flex-col items-start gap-3 text-start outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:after:ring-2 focus-visible:after:ring-ring">
                    <span className="grid size-12 place-items-center rounded-2xl bg-(--tone) text-tile-ink">{p.finishedAt ? <TrophyIcon className="size-6" aria-hidden /> : <HammerIcon className="size-6" aria-hidden />}</span>
                    <span className="block"><span className="bidi line-clamp-2 text-lg leading-snug font-bold">{t(p.title)}</span><span className="mt-1 line-clamp-1 text-sm text-muted-foreground">{quest ? `${t(STYLES[quest.style].name)} · ${t(LENGTHS[quest.length].name)}` : t('Code project')}{p.lesson && !p.title.includes(p.lesson.title) ? ` · ${p.lesson.title}` : ''}</span></span>
                  </button>
                  <div className="space-y-2"><span className="flex gap-1" aria-hidden>{Array.from({ length: of }, (_, i) => <span key={i} className={cn('h-2 flex-1 rounded-full', i < got ? 'bg-(--tone)' : 'bg-muted')} />)}</span><p className="flex items-center justify-between text-sm text-muted-foreground"><span>{p.finishedAt ? t('Finished') : quest ? t('{a} of {b} levels', { a: got, b: of }) : t('Step {a} of {b}: {name}', { a: got + 1, b: of, name: t(STEPS[got][1]) })}</span>{stars > 0 && <span className="flex items-center gap-1 font-semibold text-foreground tabular-nums"><StarIcon className="size-4 fill-[#ffc83d] text-[#e5a50a]" aria-hidden /> {stars}</span>}</p></div>
                  <span className="absolute end-3 top-3 z-10"><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" className="rounded-full" aria-label={t('More for {title}', { title: t(p.title) })}><MoreHorizontalIcon /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem variant="destructive" onSelect={() => void remove(p)}><Trash2Icon /> {t('Delete')}</DropdownMenuItem></DropdownMenuContent></DropdownMenu></span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <Empty className="border border-dashed"><EmptyHeader><EmptyTitle>{t('No projects yet')}</EmptyTitle><EmptyDescription>{t('Your projects are kept here. Every new lesson also has one near the end.')}</EmptyDescription></EmptyHeader></Empty>
      )}
      <CreateProject open={making && ready} lessonId={lessonId} onClose={close} />
    </div>
  );
}
