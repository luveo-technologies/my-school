'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { CheckIcon, PlayIcon, WandSparklesIcon } from 'lucide-react';
import { cn } from 'cn';
import type { Course, PblContent, Project } from '@/types';
import { Button } from '@/components/ui/button';
import { useT } from '@/lib/i18n';
import { planOf, startProject } from '@/lib/content/projects';
import { aboutCode } from '@/lib/content/make';
import { planFromLesson } from '@/lib/project/create';
import { STYLES } from '@/lib/project/quest';
import { db } from '@/lib/storage/db';
import { Rich } from '@/components/maths/math-text';

export function PblPage({ content, title, course, page, onChange }: { content: PblContent; title: string; course: Course; page: string; onChange?: () => void }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  // The project the student already began on this page, if there is one.
  const [began, setMine] = useState<Project | null>(null);
  useEffect(() => { void db.projects.orderBy('updatedAt').reverse().filter((p) => p.lesson?.id === course.id && p.lesson.page === page).first().then((p) => setMine(p ?? null)); }, [course.id, page]);
  // Older lessons had code projects. Outside a lesson about code, the student now gets levels made from the lesson.
  const planned = planOf({ made: content.project, templateId: content.templateId });
  const swap = !planned.quest && !aboutCode(course);
  const template = useMemo(() => (swap ? planFromLesson(course, { length: 'medium' }) : planned), [swap, course, content]);
  const brief = swap ? template.brief : content.brief;
  const quest = template.quest;
  const mine = swap && !began?.quest ? null : began;
  const begin = () => { setBusy(true); void startProject(template, { brief, lesson: { id: course.id, title: course.title, page } }).then((id) => router.push(`/project-workspace/${id}`)); };
  const done = mine?.quest ? Object.keys(mine.quest.levels).length : 0;
  return (
    <div className="ground ground-mint @container grid min-h-full w-full place-items-center px-5 py-8">
      <div className="grid w-full max-w-4xl items-center gap-8 @2xl:grid-cols-[1.15fr_1fr]">
        <div className="space-y-4">
          {quest && <p className="flex flex-wrap gap-2 text-sm font-semibold"><span className="rounded-full bg-[#141a3c] px-3 py-1 text-white">{t(STYLES[quest.style].name)}</span><span className="rounded-full bg-card px-3 py-1">{t('{n} levels', { n: quest.levels.length })}</span><span className="rounded-full bg-card px-3 py-1">{template.minutes < 90 ? t('about {n} min', { n: template.minutes }) : t('over some days')}</span></p>}
          <h2 className="bidi text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">{swap ? template.title : title}</h2>
          <p className="text-lg leading-relaxed"><Rich text={brief} /></p>
          {!quest && <p className="text-sm text-muted-foreground">{t('About {n} minutes. You plan it, build it, check it and explain it.', { n: template.minutes })}</p>}
          <div className="flex flex-wrap gap-2 [--primary:#141a3c] [--primary-foreground:#fff]">
            {mine && <Button size="lg" className="h-12 rounded-full px-6" onClick={() => router.push(`/project-workspace/${mine.id}`)}><PlayIcon className="fill-current" /> {t('Go on with your project')}</Button>}
            <Button size="lg" className="h-12 rounded-full px-6" variant={mine ? 'outline' : 'default'} disabled={busy} onClick={begin}>{!mine && <PlayIcon className="fill-current" />} {mine ? t('Start again') : quest ? t('Start level 1') : t('Start building')}</Button>
            {onChange && <Button size="lg" className="h-12 rounded-full px-6" variant="outline" onClick={onChange}><WandSparklesIcon /> {t('Change it')}</Button>}
          </div>
        </div>
        <ol className="space-y-2.5">{(quest?.levels.map((l) => ({ id: l.id, name: l.title, note: l.goal })) ?? template.checks.map((c) => ({ id: c.id, name: t(c.label), note: '' }))).map((l, i) => <li key={l.id} className={cn('flex items-center gap-3 rounded-2xl bg-card p-3', i % 2 && 'ms-6')}><span className={cn('grid size-10 shrink-0 place-items-center rounded-full text-sm font-extrabold tabular-nums', i < done ? 'bg-[#ffc83d] text-[#4a3200]' : i === done ? 'bg-[#12805a] text-white' : 'bg-muted')}>{i < done ? <CheckIcon className="size-5" strokeWidth={3} /> : i + 1}</span><span className="min-w-0"><strong className="bidi block leading-snug">{l.name}</strong>{l.note && <span className="bidi line-clamp-1 text-sm text-muted-foreground">{l.note}</span>}</span></li>)}</ol>
      </div>
    </div>
  );
}
