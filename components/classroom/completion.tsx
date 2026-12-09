'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ArrowRightIcon, BookmarkIcon, FileCheckIcon, HammerIcon } from 'lucide-react';
import type { Course, TopicId } from '@/types';
import { CreatePapers } from '@/components/daily/create-papers';
import { PlanChat } from '@/components/generate/plan-chat';
import { Button } from '@/components/ui/button';
import { useT, useTopicName } from '@/lib/i18n';
import { log } from '@/lib/research';
import { useDaily } from '@/stores/daily';
import { useLearning } from '@/stores/learning';
import { usePapers } from '@/stores/papers';
import { usePlayer } from '@/stores/player';
import { useRun } from '@/stores/run';
import { useUi } from '@/stores/ui';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function Completion({ course }: { course: Course }) {
  const t = useT();
  const { startedAt, goTo } = usePlayer();
  const { results, pocket, review } = useLearning();
  const wrong = review.filter((r) => r.lessonId === course.id && !r.learnedAt).length;
  const [seconds] = useState(() => (Date.now() - startedAt) / 1000);
  useEffect(() => { log({ tool: 'classroom', action: 'finish', topic: course.topic, seconds }); }, [course.topic, seconds]);
  useEffect(() => { void useRun.getState().openFor(course); }, [course.id]);
  const mine = useMemo(() => {
    const latest = new Map(results.filter((r) => r.courseId === course.id).map((r) => [r.sceneId, r]));
    return [...latest.values()];
  }, [results, course.id]);
  const got = mine.reduce((n, r) => n + r.score, 0);
  const of = mine.reduce((n, r) => n + r.total, 0);
  const saved = pocket.filter((p) => p.savedAt >= startedAt).length;
  const weak = [...new Set(mine.flatMap((r) => r.wrongTopics))].filter((x) => x !== 'other') as TopicId[];
  const project = course.scenes.findIndex((s) => s.content?.type === 'pbl');
  const name = useTopicName();
  const router = useRouter();
  const [papers, setPapers] = useState(false);
  useEffect(() => { void useDaily.getState().load(); void usePapers.getState().load(); }, []);
  const next = weak[0] ?? (course.topic === 'other' ? null : course.topic);
  return (
    <div className="cover-glow grid min-h-full place-content-center gap-4 bg-(--tone) px-4 py-8">
      <div className="w-full max-w-lg space-y-6 rounded-3xl bg-card p-6 sm:p-8">
        <div><h2 className="text-3xl font-bold tracking-tight">{t('Lesson finished')}</h2><p className="text-muted-foreground">{course.title}</p></div>
        <dl className="grid grid-cols-3 divide-x border-y py-4 text-center rtl:divide-x-reverse">
          {[[t('Quiz score'), of ? `${got}/${of}` : '–'], [t('Time'), clock(seconds)], [t('Formulas saved'), String(saved)]].map(([k, v]) => <div key={k} className="px-2"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="text-2xl font-semibold tabular-nums">{v}</dd></div>)}
        </dl>
        {wrong > 0 && !weak.length ? <p>{t(wrong === 1 ? '1 question you got wrong is waiting.' : '{n} questions you got wrong are waiting.', { n: wrong })}</p> : weak.length > 0 ? <p>{t('Practise next')}: <strong className="font-semibold">{weak.map(name).join(', ')}</strong></p> : of > 0 ? <p>{t('No weak topics in this lesson.')}</p> : <p className="text-muted-foreground">{t('You did not try the quiz. It shows you what to practise next.')}</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-brand-soft p-4">
          <div className="min-w-0 flex-1 basis-52"><h3 className="font-bold">{t('Model papers')}</h3><p className="text-sm text-muted-foreground">{t('MCQ, essay or both. O/L, A/L or a school test. Up to five at once.')}</p></div>
          <Button onClick={() => setPapers(true)}><FileCheckIcon /> {t('Make model papers')}</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {!next && wrong > 0 && <Button asChild variant="outline"><Link href={`/fix-my-maths?tab=practice&topic=${encodeURIComponent(`lesson:${course.id}`)}`}>{t('Practise now')} <ArrowRightIcon className="rtl:rotate-180" /></Link></Button>}
          {next && <Button asChild variant="outline"><Link href={`/fix-my-maths?tab=practice&topic=${next}`}>{t('Practise {topic}', { topic: name(next) })} <ArrowRightIcon className="rtl:rotate-180" /></Link></Button>}
          {project >= 0 && <Button variant="outline" onClick={() => goTo(project, false)}><HammerIcon /> {t('Do the project')}</Button>}
          <Button variant="outline" onClick={() => goTo(0, false)}>{t('Go through it again')}</Button>
          <Button variant="ghost" onClick={() => useUi.setState({ pocket: true })}><BookmarkIcon /> {t('Formula Pocket')}</Button>
        </div>
      </div>
      <CreatePapers open={papers} start={{ from: 'lesson', id: course.id }} onClose={() => setPapers(false)} onMade={() => router.push('/daily?tab=papers')} />
      <PlanChat made className="w-full max-w-lg border-0" />
    </div>
  );
}
