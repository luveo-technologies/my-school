'use client';
/** A project without code: a path of levels. Each one opens when the one before it is finished. */
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeftIcon, BookOpenIcon, CameraIcon, CheckIcon, ClockIcon, DownloadIcon, DumbbellIcon, FlagIcon, HammerIcon, LightbulbIcon, ListChecksIcon, LockIcon, MessageCircleIcon, PencilLineIcon, PresentationIcon, PuzzleIcon, StarIcon, TagIcon, TrophyIcon, ZapIcon } from 'lucide-react';
import { cn } from 'cn';
import type { Project, QuestIcon, QuestProgress } from '@/types';
import { LanguageMenu, ThemeButton } from '@/components/app/top-controls';
import { Rich } from '@/components/maths/math-text';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { APP_NAME } from '@/lib/config';
import { NO_PROGRESS, planOf } from '@/lib/content/projects';
import { download, slug } from '@/lib/files';
import { useT } from '@/lib/i18n';
import { LENGTHS, STYLES } from '@/lib/project/quest';
import { log } from '@/lib/research';
import { Big, Confetti, LevelPlayer } from './level';
import { Mentor } from './mentor';

const ICON: Record<QuestIcon, typeof LockIcon> = { learn: BookOpenIcon, words: TagIcon, play: PuzzleIcon, think: LightbulbIcon, plan: ListChecksIcon, do: HammerIcon, write: PencilLineIcon, upload: CameraIcon, show: PresentationIcon, boss: TrophyIcon };
/** [top, edge] of the round buttons, with a white or dark sign on top. */
const PAINT: [string, string, string][] = [['#5b78ff', '#3650cf', '#fff'], ['#ff8a6b', '#cf5c3e', '#40140a'], ['#2fbf92', '#1c8c69', '#05291d'], ['#4bb8f0', '#2b87b9', '#052538'], ['#b18cff', '#8059d6', '#1d0b45']];
const STEP = 136;
const sway = (i: number) => Math.round(Math.sin(i * 1.15) * 92);

export function QuestPath({ project: p, patch }: { project: Project; patch: (change: Partial<Project> | ((p: Project) => Partial<Project>)) => void }) {
  const t = useT();
  const plan = planOf(p);
  const quest = plan.quest!;
  const progress = p.quest ?? NO_PROGRESS();
  const levels = quest.levels;
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [party, setParty] = useState(false);
  const done = levels.filter((l) => progress.levels[l.id]).length;
  const all = done === levels.length;
  const at = levels.findIndex((l) => !progress.levels[l.id]);
  const now = useRef<HTMLLIElement>(null);
  useEffect(() => { if (!open) now.current?.scrollIntoView({ block: 'center' }); }, [open, at]);
  const save = (change: (q: QuestProgress) => Partial<QuestProgress>) => patch((o) => { const q = o.quest ?? NO_PROGRESS(); return { quest: { ...q, ...change(q) } }; });
  const finish = (id: string, stars: 1 | 2 | 3, xp: number, next: boolean) => {
    const before = progress.levels[id];
    const last = !before && done + 1 === levels.length;
    patch((o) => {
      const q = o.quest ?? NO_PROGRESS();
      const old = q.levels[id];
      const best = { stars: Math.max(old?.stars ?? 1, stars) as 1 | 2 | 3, xp: Math.max(old?.xp ?? 0, xp), at: Date.now() };
      const list = { ...q.levels, [id]: best };
      return { quest: { ...q, levels: list, xp: Object.values(list).reduce((n, l) => n + l.xp, 0) }, ...(last ? { finishedAt: o.finishedAt ?? Date.now(), stage: 'reflect' as const } : {}) };
    });
    log({ tool: 'project', action: last ? 'finish' : 'level', topic: plan.topic });
    const following = levels[levels.findIndex((l) => l.id === id) + 1];
    if (last) setParty(true);
    setOpen(next && !before && following ? following.id : null);
  };
  const level = levels.find((l) => l.id === open);
  if (level) return <LevelPlayer key={level.id} project={{ ...p, quest: progress }} level={level} onSave={save} onDone={(stars, xp, next) => finish(level.id, stars, xp, next)} onClose={() => setOpen(null)} />;

  const stars = Object.values(progress.levels).reduce((n, l) => n + l.stars, 0);
  const height = levels.length * STEP + 150;
  const spot = (i: number) => ({ x: 200 + sway(i), y: 78 + i * STEP });
  const road = (to: number) => Array.from({ length: to }, (_, i) => { const a = spot(i), b = spot(i + 1); const m = (a.y + b.y) / 2; return `${i ? '' : `M${a.x} ${a.y}`}C${a.x} ${m} ${b.x} ${m} ${b.x} ${b.y}`; }).join('');
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur-md sm:px-5">
        <Button variant="ghost" size="icon" className="rounded-full" asChild><Link href="/pbl-v3" aria-label={t('Back to projects')}><ArrowLeftIcon className="rtl:rotate-180" /></Link></Button>
        <h1 className="bidi min-w-0 flex-1 truncate text-lg font-extrabold tracking-tight">{t(p.title)}</h1>
        <span className="flex items-center gap-1.5 px-2 font-bold tabular-nums" title={t('Stars')}><StarIcon className="size-5 fill-[#ffc83d] text-[#e5a50a]" aria-label={t('Stars')} /> {stars}</span>
        <span className="flex items-center gap-1.5 px-2 font-bold tabular-nums"><ZapIcon className="size-5 fill-[#ff8a6b] text-[#e8552b]" aria-hidden /> {progress.xp} XP</span>
        <span className="max-sm:hidden"><LanguageMenu /></span><span className="max-sm:hidden"><ThemeButton /></span>
      </header>
      <div className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 lg:grid-cols-[21rem_1fr] lg:items-start">
        <aside className="space-y-4 lg:sticky lg:top-22">
          <section className="space-y-4 rounded-3xl bg-[#16235f] p-5 text-white dark:bg-[#1c2a72]">
            <p className="text-sm font-semibold text-white/80">{t(STYLES[quest.style].name)} · {t(LENGTHS[quest.length].name)}</p>
            <p className="text-lg leading-relaxed font-medium"><Rich text={t(p.brief)} /></p>
            <div className="space-y-2"><div className="h-3 overflow-hidden rounded-full bg-white/20" aria-hidden><div className="h-full rounded-full bg-[#ffc83d] transition-[width] duration-700" style={{ width: `${(done / levels.length) * 100}%` }} /></div><p className="flex justify-between text-sm font-medium text-white/85"><span>{t('{a} of {b} levels', { a: done, b: levels.length })}</span><span className="flex items-center gap-1.5"><ClockIcon className="size-4" />{plan.minutes < 90 ? t('about {n} min', { n: plan.minutes }) : t('over some days')}</span></p></div>
          </section>
          <Button variant="outline" size="lg" className="h-12 w-full rounded-2xl" onClick={() => setAsking(true)}><MessageCircleIcon /> {t('Ask your teacher')}</Button>
          {p.lesson && <Button variant="ghost" size="lg" className="h-12 w-full rounded-2xl" asChild><Link href={`/classroom/${p.lesson.id}`}><BookOpenIcon /> <span className="truncate">{t('Look at the lesson again')}</span></Link></Button>}
        </aside>
        <main className="flex justify-center overflow-x-clip">
          <ol className="relative w-[400px] max-w-full" style={{ height }} aria-label={t('Levels')}>
            <svg viewBox={`0 0 400 ${height}`} className="absolute start-1/2 top-0 h-full w-[400px] -translate-x-1/2 rtl:translate-x-1/2" aria-hidden>
              <path d={road(levels.length)} fill="none" className="stroke-muted" strokeWidth="16" strokeLinecap="round" />
              <path d={road(Math.min(done, levels.length))} fill="none" stroke="#ffc83d" strokeWidth="16" strokeLinecap="round" />
              <path d={road(levels.length)} fill="none" stroke="var(--background)" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 15" />
            </svg>
            {levels.map((l, i) => {
              const got = progress.levels[l.id];
              const here = i === at;
              const locked = !got && !here;
              const Icon = locked ? LockIcon : got ? CheckIcon : ICON[l.icon] ?? DumbbellIcon;
              const [top, edge, sign] = got ? ['#ffc83d', '#d99a0b', '#4a3200'] : PAINT[i % PAINT.length];
              const { x, y } = spot(i);
              const left = sway(i) > 20;
              return (
                <li key={l.id} ref={here ? now : undefined} className="absolute" style={{ left: `calc(50% + ${x - 200}px)`, top: y }}>
                  <button type="button" disabled={locked} onClick={() => setOpen(l.id)} aria-label={`${t('Level {n}', { n: i + 1 })}: ${l.title}. ${locked ? t('Locked') : got ? t('{n} of 3 stars', { n: got.stars }) : t('Start')}`} style={{ '--top': top, '--edge': edge, color: locked ? undefined : sign } as CSSProperties} className={cn('group absolute grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full outline-none transition-[translate,box-shadow] focus-visible:ring-4 focus-visible:ring-ring', locked ? 'bg-muted text-muted-foreground shadow-[0_7px_0_var(--border)]' : 'bg-(--top) shadow-[0_8px_0_var(--edge)] active:translate-y-[calc(-50%+7px)] active:shadow-[0_1px_0_var(--edge)]')}>
                    {here && <span className="absolute -inset-2.5 rounded-full border-4 border-(--top)/40 motion-safe:animate-pulse" aria-hidden />}
                    <span className="absolute inset-2 rounded-full bg-white/18 [clip-path:ellipse(70%_44%_at_50%_16%)]" aria-hidden />
                    <Icon className={cn('relative', locked ? 'size-7' : 'size-9')} strokeWidth={got ? 3.4 : 2.4} aria-hidden />
                  </button>
                  {here && <span className="absolute bottom-13 -translate-x-1/2 rounded-xl border-2 bg-card px-3 py-1 text-sm font-extrabold whitespace-nowrap text-brand shadow-sm motion-safe:animate-[float-y_1.8s_ease-in-out_infinite]" aria-hidden>{done ? t('Go on') : t('Start')}</span>}
                  {got && <span className="absolute top-11 flex -translate-x-1/2 gap-0.5 rounded-full border bg-card px-1.5 py-0.5" aria-hidden>{[1, 2, 3].map((n) => <StarIcon key={n} className={cn('size-4', n <= got.stars ? 'fill-[#ffc83d] text-[#e5a50a]' : 'fill-muted text-border')} />)}</span>}
                  <span className={cn('absolute top-0 -translate-y-1/2 text-sm leading-snug', left ? 'end-15 text-end' : 'start-15', locked && 'text-muted-foreground')} style={{ width: `min(9rem, calc(50vw - ${left ? 68 - sway(i) : 68 + sway(i)}px))`, ...(left ? { right: 60, left: 'auto', textAlign: 'right' } : { left: 60, right: 'auto', textAlign: 'left' }) }}><strong className="bidi block text-[15px]">{l.title}</strong><span className="bidi line-clamp-2 text-muted-foreground">{l.goal}</span></span>
                </li>
              );
            })}
            <li className="absolute" style={{ left: `calc(50% + ${sway(levels.length)}px)`, top: spot(levels.length).y }}>
              <span className={cn('absolute grid size-22 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-3xl', all ? 'bg-[#ffc83d] text-[#4a3200] shadow-[0_8px_0_#d99a0b]' : 'bg-muted text-muted-foreground shadow-[0_7px_0_var(--border)]')}>{all ? <TrophyIcon className="size-10" aria-label={t('Project finished')} /> : <FlagIcon className="size-8" aria-label={t('The end')} />}</span>
            </li>
          </ol>
        </main>
      </div>
      {all && <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 border-t bg-good-soft px-4 py-4"><p className="text-lg font-extrabold text-good-text">{t('Project finished')} · {t('{n} of {of} stars', { n: stars, of: levels.length * 3 })}</p><Big good onClick={() => download(`${slug(p.title)}.html`, workPage(p), 'text/html')}><DownloadIcon className="size-5" /> {t('Save my work')}</Big></div>}
      {party && <div className="pointer-events-none fixed inset-0 z-30" onAnimationEnd={(e) => { if (e.target === e.currentTarget.querySelector('span:last-child')) setParty(false); }}><Confetti /></div>}
      <Sheet open={asking} onOpenChange={setAsking}><SheetContent className="w-full gap-0 sm:max-w-md"><SheetHeader><SheetTitle>{t('Ask your teacher')}</SheetTitle><SheetDescription>{t('You get a hint first, not the answer.')}</SheetDescription></SheetHeader><div className="min-h-0 flex-1 border-t"><Mentor project={p} logs={[]} onChat={(fn) => patch((o) => ({ chat: fn(o.chat) }))} /></div></SheetContent></Sheet>
    </div>
  );
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** The texts and photos of a project as one page that opens anywhere. */
function workPage(p: Project): string {
  const quest = planOf(p).quest!;
  const q = p.quest ?? NO_PROGRESS();
  const parts = quest.levels.flatMap((l) => l.tasks.flatMap((k) => {
    const proof = q.proofs[k.id];
    if (!proof && !q.writing[k.id]) return [];
    const files = (proof?.files ?? []).map((f) => (f.mime.startsWith('image/') ? `<img src="data:${f.mime};base64,${f.data}" alt="${esc(f.name)}">` : `<pre>${esc(f.data)}</pre>`)).join('');
    return [`<section><h2>${esc(l.title)}</h2><p class="ask">${esc(k.prompt)}</p>${q.writing[k.id] ?? proof?.text ? `<p>${esc(q.writing[k.id] ?? proof?.text ?? '')}</p>` : ''}${files}</section>`];
  }));
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(p.title)}</title><style>body{font:17px/1.6 system-ui,sans-serif;max-width:720px;margin:0 auto;padding:32px 20px;color:#141a3c}h1{font-size:34px;line-height:1.2}h2{margin:32px 0 4px}.ask{color:#535b7e}p{white-space:pre-line}img{width:100%;border-radius:14px;margin:8px 0}pre{white-space:pre-wrap;background:#eef2fd;padding:14px;border-radius:14px}</style><h1>${esc(p.title)}</h1><p>${esc(p.brief)}</p>${parts.join('')}<p class="ask">${new Date(p.finishedAt ?? p.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} · ${APP_NAME}</p></html>`;
}
