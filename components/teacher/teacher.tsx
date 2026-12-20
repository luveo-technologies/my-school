'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpenIcon, XIcon } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import type { ErrorType, TopicId } from '@/types';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ERROR_NAMES } from '@/lib/config';
import { useT, useTopicName } from '@/lib/i18n';
import { CODE, parseCsv } from '@/lib/research';
import { db } from '@/lib/storage/db';
import { useUi } from '@/stores/ui';

interface Entry { id: string; studentCode: string; topic: string; errorType: string; answerCheck: string; tool: string; action: string }
const count = (list: string[]) => list.reduce<Record<string, number>>((n, k) => ({ ...n, [k]: (n[k] ?? 0) + 1 }), {});
const percent = (rows: Entry[]) => { const seen = rows.filter((r) => r.answerCheck); return seen.length ? Math.round((seen.filter((r) => r.answerCheck === 'skipped').length / seen.length) * 100) : null; };

function Bars({ data, unit, max }: { data: { name: string; value: number }[]; unit: string; max?: number }) {
  const t = useT();
  if (!data.length) return <p className="py-8 text-sm text-muted-foreground">{t('Nothing recorded for this yet.')}</p>;
  return (
    <ChartContainer config={{ value: { label: unit, color: 'var(--brand)' } }} className="aspect-auto w-full" style={{ height: data.length * 44 + 12 }}>
      <BarChart accessibilityLayer data={data} layout="vertical" margin={{ left: 0, right: 40, top: 0, bottom: 0 }}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" hide domain={[0, max ?? 'dataMax']} />
        <YAxis type="category" dataKey="name" width={132} tickLine={false} axisLine={false} tick={{ fontSize: 13 }} />
        <ChartTooltip cursor={{ fill: 'var(--muted)' }} content={<ChartTooltipContent />} />
        <Bar dataKey="value" fill="var(--color-value)" radius={4} barSize={20} isAnimationActive={false}><LabelList dataKey="value" position="right" className="fill-foreground" fontSize={13} formatter={(v: unknown) => (max === 100 ? `${String(v)}%` : String(v))} /></Bar>
      </BarChart>
    </ChartContainer>
  );
}
export function Teacher() {
  const t = useT();
  const topicName = useTopicName();
  const [mine, setMine] = useState<Entry[] | null>(null);
  const [opened, setOpened] = useState<{ name: string; rows: Entry[] }[]>([]);
  const [who, setWho] = useState('all');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { void db.events.toArray().then((r) => setMine(r.map((e) => ({ id: e.id, studentCode: e.studentCode, topic: e.topic, errorType: e.errorType, answerCheck: e.answerCheck, tool: e.tool, action: e.action })))); }, []);
  const read = async (files: FileList | null) => {
    for (const f of files ?? []) {
      const rows = parseCsv((await f.text()).replace(/^\uFEFF/, '')).filter((r) => CODE.test(r.studentCode ?? '')).map((r): Entry => ({ id: r.id, studentCode: r.studentCode, topic: r.topic, errorType: r.errorType, answerCheck: r.answerCheck, tool: r.tool, action: r.action }));
      if (!rows.length) toast.error(t('{name} is not a My School log', { name: f.name }));
      else setOpened((o) => [...o.filter((x) => x.name !== f.name), { name: f.name, rows }]);
    }
    if (input.current) input.current.value = '';
  };
  const all = useMemo(() => [...new Map([...(mine ?? []), ...opened.flatMap((o) => o.rows)].map((r) => [r.id, r])).values()], [mine, opened]);
  const codes = useMemo(() => [...new Set(all.map((r) => r.studentCode))].sort(), [all]);
  const rows = who === 'all' ? all : all.filter((r) => r.studentCode === who);
  const missed = rows.filter((r) => r.topic && (r.errorType || r.action === 'wrong'));
  const topics = Object.entries(count(missed.map((r) => r.topic))).map(([k, value]) => ({ name: topicName(k as TopicId), value })).sort((a, b) => b.value - a.value);
  const errors = Object.entries(count(rows.filter((r) => r.errorType).map((r) => r.errorType))).map(([k, value]) => ({ name: t(ERROR_NAMES[k as ErrorType] ?? k), value })).sort((a, b) => b.value - a.value);
  const skipped = (who === 'all' ? codes : [who]).flatMap((c) => { const value = percent(all.filter((r) => r.studentCode === c)); return value === null ? [] : [{ name: c, value }]; }).sort((a, b) => b.value - a.value);
  const open = <><input ref={input} type="file" accept=".csv,text/csv" multiple hidden onChange={(e) => void read(e.target.files)} /><Button variant="outline" onClick={() => input.current?.click()}><FolderOpenIcon /> {t('Open log files')}</Button></>;
  const box = 'min-w-0 rounded-2xl border bg-card p-4 sm:p-5';
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <header className="flex flex-wrap items-end gap-3">
        <div className="me-auto space-y-1.5"><h1 className="text-2xl font-semibold sm:text-3xl">{t('Teacher view')}</h1><p className="text-muted-foreground">{t('Which topics and mistakes need class time. Students are shown by code only.')}</p></div>
        {all.length > 0 && <><Select value={who} onValueChange={setWho}><SelectTrigger className="w-40" aria-label={t('Student')}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{t('All students ({n})', { n: codes.length })}</SelectItem>{codes.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>{open}</>}
      </header>
      {opened.length > 0 && <ul className="flex flex-wrap gap-2">{opened.map((o) => <li key={o.name} className="inline-flex items-center gap-1 rounded-full border bg-card py-0.5 pe-1 ps-3 text-sm">{o.name}<Button variant="ghost" size="icon-xs" className="rounded-full" onClick={() => { setOpened((x) => x.filter((y) => y.name !== o.name)); setWho('all'); }} aria-label={t('Close {name}', { name: o.name })}><XIcon /></Button></li>)}</ul>}
      {mine && !all.length ? (
        <Empty className="border"><EmptyHeader><EmptyTitle>{t('No records yet')}</EmptyTitle><EmptyDescription>{t('Turn on Research Mode on a student’s device, or open the CSV files you saved from their devices.')}</EmptyDescription></EmptyHeader><EmptyContent className="flex-row flex-wrap justify-center"><Button onClick={() => useUi.setState({ research: true })}>{t('Set up Research Mode')}</Button>{open}</EmptyContent></Empty>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className={box}><h2 className="mb-3 font-medium">{t('Mistakes by topic')}</h2><Bars data={topics} unit={t('Mistakes')} /></section>
            <section className={box}><h2 className="mb-3 font-medium">{t('Kinds of mistake')}</h2><Bars data={errors} unit={t('Mistakes')} /></section>
          </div>
          <section className={box}><h2 className="font-medium">{t('Answer checks skipped')}</h2><p className="mb-3 text-sm text-muted-foreground">{t('How often a student pressed Skip when asked to check a final answer.')}</p><Bars data={skipped} unit={t('Skipped, %')} max={100} /></section>
          <section className="overflow-hidden rounded-2xl border bg-card">
            <Table><TableHeader><TableRow><TableHead className="ps-5">{t('Student')}</TableHead><TableHead className="text-end">{t('Actions')}</TableHead><TableHead className="text-end">{t('Mistakes')}</TableHead><TableHead>{t('Hardest topic')}</TableHead><TableHead className="pe-5 text-end">{t('Checks skipped')}</TableHead></TableRow></TableHeader>
              <TableBody>{(who === 'all' ? codes : [who]).map((c) => { const r = all.filter((x) => x.studentCode === c); const m = r.filter((x) => x.topic && (x.errorType || x.action === 'wrong')); const worst = Object.entries(count(m.map((x) => x.topic))).sort((a, b) => b[1] - a[1])[0]?.[0] as TopicId | undefined; const skip = percent(r); return <TableRow key={c}><TableCell className="ps-5 font-mono">{c}</TableCell><TableCell className="text-end tabular-nums">{r.length}</TableCell><TableCell className="text-end tabular-nums">{m.length}</TableCell><TableCell>{worst ? topicName(worst) : ''}</TableCell><TableCell className="pe-5 text-end tabular-nums">{skip === null ? '' : `${skip}%`}</TableCell></TableRow>; })}</TableBody>
            </Table>
          </section>
        </>
      )}
    </div>
  );
}
