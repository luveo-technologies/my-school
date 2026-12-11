'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowRightIcon } from 'lucide-react';
import type { QuizQuestion, ReviewItem, TopicId } from '@/types';
import { Fields, isRight, NO_REPLY, Why, type Reply } from '@/components/classroom/quiz-view';
import { HintLadder } from '@/components/maths/hint-ladder';
import { Rich } from '@/components/maths/math-text';
import { ProblemCard } from '@/components/maths/problem-card';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useT, useTopicName } from '@/lib/i18n';
import { practice, storyKind } from '@/lib/practice';
import { log } from '@/lib/research';
import { groupReview, useLearning } from '@/stores/learning';
import { useSettings } from '@/stores/settings';

const newSeed = () => Math.floor(Math.random() * 1e6);
/** The one that has waited longest. A question answered wrong just now goes to the back. */
const oldest = (list: ReviewItem[], not?: string) => { const l = [...list].sort((a, b) => a.at - b.at); return l.find((r) => r.id !== not) ?? l[0] ?? null; };

/** Only things this student got wrong. Maths comes back with new numbers, other subjects with the same question. */
export function Practice({ first }: { first?: string }) {
  const t = useT();
  const topicName = useTopicName();
  const { workedFirst, set } = useSettings();
  const review = useLearning((s) => s.review);
  const groups = useMemo(() => groupReview(review), [review]);
  const [key, setKey] = useState(() => (groups.some((g) => g.key === first) ? first! : 'all'));
  const [early, setEarly] = useState(false);
  // The question on screen stays the same while the list behind it changes.
  const waiting = (k: string, all: boolean) => groups.filter((g) => k === 'all' || g.key === k).flatMap((g) => (all ? g.items : g.due));
  const [now, setNow] = useState(() => ({ item: oldest(waiting(key, false)), seed: newSeed() }));
  const [done, setDone] = useState(false);
  // Mistakes can arrive from the server, or fall due, while this page is open.
  if (!now.item) { const next = oldest(waiting(key, early)); if (next) setNow({ item: next, seed: newSeed() }); }
  const show = (k: string, all: boolean, not?: string) => { setKey(k); setEarly(all); setDone(false); setNow({ item: oldest(waiting(k, all), not), seed: newSeed() }); };
  const learned = review.filter((r) => r.learnedAt).length;
  const due = groups.reduce((n, g) => n + g.due.length, 0);
  const name = (g: { topic: TopicId; lesson: string }) => (g.topic === 'other' ? g.lesson || t('Other questions') : topicName(g.topic));
  const { item, seed } = now;
  const problem = useMemo(() => (item && !item.item ? practice(item.topic, seed, item.topic === 'word-problems' ? storyKind(item.question) : undefined) : null), [item, seed]);
  const example = useMemo(() => (problem ? practice(problem.topic, seed + 5) : null), [problem, seed]);

  if (!groups.length)
    return (
      <Empty className="border">
        <EmptyHeader><EmptyTitle>{learned ? t('You have learned everything on your list') : t('Nothing to practise yet')}</EmptyTitle><EmptyDescription>{t('When you get a question wrong in a lesson, it is saved and you can try it again here.')}</EmptyDescription></EmptyHeader>
        <EmptyContent><Button asChild><Link href="/">{t('Start a lesson')}</Link></Button></EmptyContent>
      </Empty>
    );
  const solved = (tries = 1) => { setDone(true); if (tries === 1 && item) void useLearning.getState().gotRight([item.id]); };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {groups.length > 1 && (
          <nav aria-label={t('What to practise')} className="contents">
            {[{ key: 'all', label: t('Everything'), n: due }, ...groups.map((g) => ({ key: g.key, label: name(g), n: g.due.length }))].map((g) => (
              <button key={g.key} type="button" aria-pressed={key === g.key} onClick={() => show(g.key, false)} className="inline-flex h-9 max-w-64 items-center gap-2 rounded-lg border bg-card px-3 text-sm outline-none hover:border-brand/50 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-brand aria-pressed:bg-brand-soft max-md:h-11"><span className="truncate">{g.label}</span><span className="text-muted-foreground tabular-nums">{g.n}</span></button>
            ))}
          </nav>
        )}
        <p className="ms-auto text-sm text-muted-foreground tabular-nums">{t('{n} for today', { n: due })}{learned > 0 && <> · {t('{n} learned', { n: learned })}</>}</p>
      </div>
      {!item ? (
        <Empty className="border">
          <EmptyHeader><EmptyTitle>{t('Done for today')}</EmptyTitle><EmptyDescription>{t('These questions come back tomorrow. Get them right again and they leave this list.')}</EmptyDescription></EmptyHeader>
          <EmptyContent><Button variant="outline" onClick={() => show(key, true)}>{t('Practise them now')}</Button></EmptyContent>
        </Empty>
      ) : (
        <div className="mx-auto max-w-3xl space-y-5">
          <div className="space-y-1 border-s-2 border-warn ps-3 text-[15px]">
            <p className="text-sm text-muted-foreground">{item.lesson ? t('You got this wrong in “{title}”', { title: item.lesson }) : t('You got this wrong')}</p>
            {problem && <p><Rich text={item.question} plain /></p>}
          </div>
          {problem && <Label className="font-normal"><Switch checked={workedFirst} onCheckedChange={(v) => set({ workedFirst: v })} /> {t('Show a similar worked example first')}</Label>}
          {problem && example && workedFirst && (
            <section className="space-y-2 rounded-2xl border p-4"><h2 className="text-sm font-medium text-brand">{t('Worked example')}</h2><p><Rich text={example.text} /></p><ol className="list-decimal space-y-1 ps-5 text-[15px]">{example.steps.map((s, i) => <li key={i} className="marker:text-muted-foreground"><div className="overflow-x-auto scroll-thin"><Rich text={s} /></div></li>)}</ol></section>
          )}
          {problem ? <ProblemCard key={seed} problem={problem} tool="practice" source="practice" review={item.id} onSolved={solved} /> : <Again key={seed} item={item} q={item.item!} onRight={solved} onWrong={() => setDone(true)} />}
          <div className="flex justify-end"><Button variant={done ? 'default' : 'ghost'} onClick={() => show(key, early, item.id)}>{done ? t('Next question') : t('Skip this one')} <ArrowRightIcon className="rtl:rotate-180" /></Button></div>
        </div>
      )}
    </div>
  );
}
function Again({ item, q, onRight, onWrong }: { item: ReviewItem; q: QuizQuestion; onRight: () => void; onWrong: () => void }) {
  const t = useT();
  const [draft, setDraft] = useState(NO_REPLY);
  const [reply, setReply] = useState<Reply>();
  const [unread, setUnread] = useState(false);
  const check = () => {
    if (reply) return;
    const right = isRight(q, draft);
    if (right === null) return setUnread(true);
    setReply({ ...draft, right });
    log({ tool: 'practice', action: right ? 'correct' : 'wrong', topic: q.topic, note: draft.text });
    if (right) return onRight();
    void useLearning.getState().addMistake({ topic: q.topic, errorType: 'other', question: q.prompt, source: 'practice', item: q, again: item.id });
    onWrong();
  };
  return (
    <article className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
      <h2 className="text-[17px] leading-relaxed font-medium"><Rich text={q.prompt} /></h2>
      <Fields q={q} draft={draft} onChange={(d) => { setDraft(d); setUnread(false); }} onEnter={check} reply={reply} />
      {unread && <p role="status" className="text-sm text-warn-text">{t('I could not read that. Use the maths keys above.')}</p>}
      {reply ? <div role="status" className="space-y-3 animate-in fade-in"><p className={reply.right ? 'font-medium text-good-text' : 'font-medium text-warn-text'}>{reply.right ? t('Right.') : t('Not this time.')}</p><Why q={q} /></div> : <div className="flex flex-wrap items-start justify-between gap-3"><HintLadder hints={q.hints} topic={q.topic} tool="practice" className="min-w-0 flex-1" /><Button onClick={check} disabled={q.kind === 'short' ? !draft.text.trim() : !draft.picked.length}>{t('Check')}</Button></div>}
    </article>
  );
}
