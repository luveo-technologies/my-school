'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRightIcon, FlameIcon, ZapIcon } from 'lucide-react';
import type { Day, Project } from '@/types';
import { useT } from '@/lib/i18n';
import { planOf } from '@/lib/content/projects';
import { dateKey, streakOf } from '@/lib/quests/days';
import { db } from '@/lib/storage/db';
import { toneVar } from '@/lib/tone';
import { groupReview, useLearning } from '@/stores/learning';
import { useSettings } from '@/stores/settings';
import { Library } from './library';
import { PromptBox } from './prompt-box';

/** Three lines of working: two right, one wrong. It is what Fix My Work does. */
function Marked() {
  return (
    <svg viewBox="0 0 120 92" className="w-30 shrink-0 max-lg:hidden" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 14h74M4 46h58M4 78h68" stroke="var(--tile-ink)" strokeWidth="7" opacity=".22" />
      <path d="M94 13l6 6 13-13M94 77l6 6 13-13" stroke="var(--tile-ink)" strokeWidth="5" />
      <path d="M97 39l14 14M111 39L97 53" stroke="#fff" strokeWidth="6" />
    </svg>
  );
}
const TILE = 'cover-glow flex flex-col rounded-3xl bg-(--tone) p-4 text-tile-ink sm:p-5';
const LINK = 'outline-none focus-visible:ring-[3px] focus-visible:ring-tile-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background';
const PILL = `inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors max-md:min-h-11 ${LINK}`;

/** How far a project is: levels, or checks in a code project. */
const stepsOf = (p: Project, t: ReturnType<typeof useT>) => { const levels = planOf(p).quest?.levels.length; return levels ? t('{a} of {b} levels', { a: Object.keys(p.quest?.levels ?? {}).length, b: levels }) : t('{a} of {b} checks pass', { a: p.passed.length, b: p.checks.length }); };

export function Home() {
  const t = useT();
  const [text, setText] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [days, setDays] = useState<Day[]>([]);
  useEffect(() => { void db.projects.orderBy('updatedAt').reverse().limit(5).toArray().then(setProjects); void db.days.orderBy('id').reverse().limit(400).toArray().then((d) => setDays(d.reverse())); }, []);
  const due = useLearning((s) => groupReview(s.review).reduce((n, g) => n + g.due.length, 0));
  const saved = useLearning((s) => s.pocket.length);
  const name = useSettings((s) => s.nickname).trim();
  const last = projects[0];
  const today = days.find((d) => d.id === dateKey());
  const left = today?.levels.filter((l) => !l.doneAt).length ?? 0;
  const streak = streakOf(days);
  return (
    <div className="mx-auto w-full max-w-5xl px-3 sm:px-6">
      <section className="hero-glow rounded-[28px] bg-hero p-3 pt-7 sm:p-6 sm:pt-9 lg:p-8 lg:pt-11">
        <h1 className="mb-4 px-2 text-3xl leading-[1.12] font-bold tracking-tight text-white sm:mb-6 sm:pe-56 sm:text-[40px]">{name ? t('{name}, what do you want to learn?', { name }) : t('What do you want to learn?')}</h1>
        <PromptBox value={text} onChange={setText} />
      </section>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:mt-4 sm:grid-cols-4 sm:gap-4">
        <Link href="/daily" style={toneVar('sun')} className={`${TILE} ${LINK} group col-span-2 justify-between gap-5`}>
          <span className="flex items-start justify-between gap-4"><span><span className="block text-xl leading-snug font-bold tracking-tight">{today && !left ? t('All levels of today are done') : left && today!.levels.length > left ? t(left === 1 ? '1 level left today' : '{n} levels left today', { n: left }) : t('Daily quests')}</span><span className="mt-1 block text-[15px] text-tile-ink/85">{days.length ? t('Short levels in your own subjects, and model papers.') : t('A short level every day in your own subjects, from your school book. And model papers for O/L and A/L.')}</span></span><FlameIcon className={streak ? 'size-13 shrink-0 fill-[#ff6a3d] text-[#b8370f]' : 'size-13 shrink-0 text-tile-ink/60'} strokeWidth={1.7} aria-hidden /></span>
          <span className="flex items-center gap-4"><span className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-tile-ink px-4 text-sm font-semibold text-white">{days.length ? t('Go to my levels') : t('Choose my subjects')} <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-1 rtl:rotate-180" /></span>{streak > 0 && <span className="flex items-center gap-1 text-sm font-bold"><ZapIcon className="size-4 fill-tile-ink" aria-hidden />{t(streak === 1 ? '1 day in a row' : '{n} days in a row', { n: streak })}</span>}</span>
        </Link>
        <section aria-label={t('Fix My Work')} style={toneVar('coral')} className={`${TILE} col-span-2`}>
          <div className="flex flex-1 items-start justify-between gap-4"><h2 className="text-xl leading-snug font-bold tracking-tight">{due ? t(due === 1 ? '1 question you got wrong is waiting.' : '{n} questions you got wrong are waiting.', { n: due }) : t('Stuck on a question from school?')}</h2><Marked /></div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href={due ? '/fix-my-maths?tab=practice' : '/fix-my-maths'} className={`${PILL} bg-tile-ink text-white hover:bg-tile-ink/85`}>{due ? t('Practise now') : t('Find my mistake')} <ArrowRightIcon className="size-4 rtl:rotate-180" /></Link>
            <Link href={due ? '/fix-my-maths' : '/fix-my-maths?tab=start'} className={`${PILL} border-2 border-tile-ink/35 hover:border-tile-ink`}>{due ? t('Find my mistake') : t('Help me start')}</Link>
          </div>
        </section>
        <Link href="/formula-pocket" style={toneVar('iris')} className={`${TILE} ${LINK} group justify-between gap-5 sm:col-span-2`}>
          <span><span className="block text-lg leading-snug font-bold tracking-tight">{t('Formula Pocket')}</span><span className="mt-1 block text-sm text-tile-ink/85">{saved ? t('{n} saved', { n: saved }) : t('See why each formula works.')}</span></span>
          <ArrowRightIcon className="size-5 transition-transform group-hover:translate-x-1 rtl:rotate-180" />
        </Link>
        <Link href={last ? `/project-workspace/${last.id}` : '/pbl-v3'} style={toneVar('mint')} className={`${TILE} ${LINK} group justify-between gap-5 sm:col-span-2`}>
          <span><span className="block text-lg leading-snug font-bold tracking-tight">{last ? <span className="line-clamp-2">{t(last.title)}</span> : t('Projects')}</span><span className="mt-1 block text-sm text-tile-ink/85">{last ? (last.finishedAt ? t('Finished') : stepsOf(last, t)) : t('Levels, stars and something real to do')}</span></span>
          <ArrowRightIcon className="size-5 transition-transform group-hover:translate-x-1 rtl:rotate-180" />
        </Link>
      </div>
      <div className="mt-12"><Library /></div>
      {projects.length > 1 && (
        <section aria-labelledby="projects" className="mt-12">
          <div className="flex items-center gap-3"><h2 id="projects" className="me-auto text-xl font-bold tracking-tight">{t('Projects')}</h2><Link href="/pbl-v3" className="rounded-sm text-sm font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{t('All projects')}</Link></div>
          <ul className="mt-3 divide-y">{projects.map((p) => <li key={p.id}><Link href={`/project-workspace/${p.id}`} className="flex items-baseline gap-4 rounded-md py-3 outline-none hover:text-project-text focus-visible:ring-2 focus-visible:ring-ring"><span className="min-w-0 flex-1 truncate font-medium">{t(p.title)}</span><span className="text-sm text-muted-foreground">{p.finishedAt ? t('Finished') : stepsOf(p, t)}</span></Link></li>)}</ul>
        </section>
      )}
    </div>
  );
}
