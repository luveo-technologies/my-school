'use client';
import { useMemo, useState } from 'react';
import { SearchIcon } from 'lucide-react';
import { cn } from 'cn';
import { matches } from '@/components/app/pocket-sheet';
import { FormulaCard } from '@/components/maths/formula-card';
import { Rich, Tex } from '@/components/maths/math-text';
import { Cover } from '@/components/app/header';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FORMULAS, type FormulaCard as Card } from '@/lib/content/formulas';
import { useT } from '@/lib/i18n';
import { seeded, shuffled } from '@/lib/math/generators';
import { log } from '@/lib/research';
import { useLearning } from '@/stores/learning';

/** Shows a question and four formulas. Choosing the right one is the skill, not the sum. */
function WhichFits({ pool }: { pool: Card[] }) {
  const t = useT();
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState({ right: 0, all: 0 });
  const { target, options } = useMemo(() => {
    const r = seeded(seed);
    const goal = shuffled(r, pool)[0];
    // Formulas that look the same in use would make two right answers.
    const others = shuffled(r, FORMULAS.filter((f) => f.id !== goal.id && f.when !== goal.when)).slice(0, 3);
    return { target: goal, options: shuffled(r, [goal, ...others]) };
  }, [seed, pool]);
  const pick = (id: string) => {
    if (picked) return;
    setPicked(id);
    const right = id === target.id;
    setScore((s) => ({ right: s.right + (right ? 1 : 0), all: s.all + 1 }));
    log({ tool: 'which-formula', action: right ? 'correct' : 'wrong', topic: target.topic });
  };
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between text-sm text-muted-foreground"><span>{t('Which formula fits?')}</span><span className="tabular-nums">{t('{a} right of {b}', { a: score.right, b: score.all })}</span></div>
      <p className="squared rounded-2xl border p-5 text-lg"><Rich text={target.example.question} /></p>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {options.map((o) => { const good = picked && o.id === target.id; const bad = picked === o.id && !good; return <button key={o.id} type="button" onClick={() => pick(o.id)} disabled={!!picked && !good && !bad} className={cn('grid min-h-24 place-items-center gap-1 overflow-x-auto scroll-thin rounded-2xl border bg-card p-4 outline-none hover:border-brand/50 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45', good && 'border-good bg-good-soft', bad && 'border-warn bg-warn-soft')}><Tex tex={o.tex} className="text-lg" /><span className="text-sm text-muted-foreground">{o.name}</span></button>; })}
      </div>
      {picked && <div role="status" className="space-y-3 animate-in fade-in"><p><span className={cn('font-medium', picked === target.id ? 'text-good-text' : 'text-warn-text')}>{picked === target.id ? t('Right.') : t('Not this one.')}</span> <Rich text={target.when} /></p><div className="space-y-1 border-s-2 ps-3">{target.example.working.map((w, i) => <p key={i}><Rich text={w} plain /></p>)}</div><Button autoFocus onClick={() => { setPicked(null); setSeed(seed + 13); }}>{t('Next question')}</Button></div>}
    </div>
  );
}
export function Pocket() {
  const t = useT();
  const pocket = useLearning((s) => s.pocket);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('all');
  const list = (tab === 'saved' ? pocket : FORMULAS).filter((f) => matches(`${f.name} ${f.when} ${f.topic.replace('-', ' ')}`, query));
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-3 pb-10 sm:px-6">
      <Cover tone="iris" title={t('Formula Pocket')} note={t('Every formula with the reason it works. It opens without the internet.')} />
      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <TabsList className="max-w-full justify-start overflow-x-auto scroll-thin"><TabsTrigger value="all">{t('All formulas')}</TabsTrigger><TabsTrigger value="saved">{t('Saved')} <span className="text-muted-foreground tabular-nums">{pocket.length}</span></TabsTrigger><TabsTrigger value="quiz">{t('Which one fits?')}</TabsTrigger></TabsList>
          {tab !== 'quiz' && <InputGroup className="ms-auto w-full sm:w-64"><InputGroupInput value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('Search formulas')} /><InputGroupAddon><SearchIcon /></InputGroupAddon></InputGroup>}
        </div>
        {(['all', 'saved'] as const).map((v) => (
          <TabsContent key={v} value={v}>
            {list.length ? <div className="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3">{list.map((f) => <FormulaCard key={f.id} card={f} />)}</div>
            : <Empty className="border"><EmptyHeader><EmptyTitle>{query ? t('No formula matches that.') : t('Nothing saved yet')}</EmptyTitle><EmptyDescription>{t('Press “Save to Pocket” on a formula here or in a lesson.')}</EmptyDescription></EmptyHeader>{!query && <EmptyContent><Button variant="outline" onClick={() => setTab('all')}>{t('See all formulas')}</Button></EmptyContent>}</Empty>}
          </TabsContent>
        ))}
        <TabsContent value="quiz"><WhichFits pool={pocket.length >= 4 ? pocket : FORMULAS} /></TabsContent>
      </Tabs>
    </div>
  );
}
