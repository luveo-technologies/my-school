'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeftIcon, CheckIcon, FileTextIcon, RotateCcwIcon, XIcon } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from 'cn';
import type { PblStage, Project } from '@/types';
import { CalculatorButton, LanguageMenu, ThemeButton } from '@/components/app/top-controls';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { planOf } from '@/lib/content/projects';
import { useMedia } from '@/lib/hooks';
import { useT } from '@/lib/i18n';
import { log } from '@/lib/research';
import { db } from '@/lib/storage/db';
import type { CheckResult } from '@/lib/project/frame';
import { CodeEditor } from './code-editor';
import { Mentor } from './mentor';
import { Preview, useRunner } from './preview';
import { QuestPath } from './quest-path';
import { Report } from './report';

const STAGES: { id: PblStage; name: string; note: string }[] = [
  { id: 'discover', name: 'Discover', note: 'Think before you code. Short answers are fine.' },
  { id: 'plan', name: 'Plan', note: 'These are the steps. Tick each one when it is done.' },
  { id: 'build', name: 'Build', note: 'Change script.js, press Run, and look at your page.' },
  { id: 'check', name: 'Check', note: 'Run the checks. Each one tries your page with real numbers.' },
  { id: 'reflect', name: 'Reflect', note: 'Say what you learned. This goes in your report.' },
];
const LANG: Record<string, string> = { html: 'html', css: 'css', js: 'javascript' };

export function ProjectRoute() {
  const t = useT();
  const id = decodeURIComponent(usePathname().split('/')[2] ?? '');
  const [project, setProject] = useState<Project | null | undefined>(undefined);
  useEffect(() => { void db.projects.get(id).then((p) => setProject(p ?? null)); }, [id]);
  if (project === undefined) return <div className="grid h-dvh place-items-center"><Spinner className="size-6" /></div>;
  if (!project) return <Empty className="h-dvh"><EmptyHeader><EmptyTitle>{t('This project is not on this device')}</EmptyTitle><EmptyDescription>{t('Open it in the browser where you made it.')}</EmptyDescription></EmptyHeader><EmptyContent><Button asChild><Link href="/pbl-v3">{t('See projects')}</Link></Button></EmptyContent></Empty>;
  return planOf(project).quest ? <Levels key={project.id} start={project} /> : <Workspace key={project.id} start={project} />;
}
/** Keeps a project, and saves it shortly after the last change and at once when the student leaves. */
function useSaved(start: Project) {
  const [p, setProject] = useState(start);
  const patch = useCallback((change: Partial<Project> | ((p: Project) => Partial<Project>)) => setProject((old) => ({ ...old, ...(typeof change === 'function' ? change(old) : change), updatedAt: Date.now() })), []);
  const latest = useRef(p);
  useEffect(() => {
    latest.current = p;
    if (p === start) return;
    const timer = setTimeout(() => void db.projects.put(p), 400);
    return () => clearTimeout(timer);
  }, [p, start]);
  useEffect(() => {
    const save = () => { if (latest.current !== start) void db.projects.put(latest.current); };
    addEventListener('pagehide', save);
    return () => { removeEventListener('pagehide', save); save(); };
  }, [start]);
  return [p, patch] as const;
}
function Levels({ start }: { start: Project }) {
  const [p, patch] = useSaved(start);
  return <QuestPath project={p} patch={patch} />;
}
function Workspace({ start }: { start: Project }) {
  const t = useT();
  const [p, patch] = useSaved(start);
  const [file, setFile] = useState('script.js');
  const [pane, setPane] = useState('steps');
  const [side, setSide] = useState('page');
  const [report, setReport] = useState(false);
  const wide = useMedia('(min-width: 1024px)');
  const template = planOf(p);
  const onChecked = useCallback((results: CheckResult[]) => {
    const passed = results.filter((r) => r.ok).map((r) => r.id);
    patch({ passed });
    log({ tool: 'project', action: passed.length === results.length ? 'checks-pass' : 'checks-fail', topic: template.topic });
    if (passed.length === results.length) toast.success(t('Every check passes'));
  }, [patch, t, template.topic]);
  const runner = useRunner(p, onChecked);
  const stage = STAGES.find((s) => s.id === p.stage)!;
  const at = STAGES.indexOf(stage);
  const done: Record<PblStage, boolean> = { discover: p.discover.every((x) => x.trim()), plan: p.plan.every((x) => x.done), build: p.files.some((f, i) => f.content !== template.files[i]?.content), check: p.passed.length === p.checks.length, reflect: !!(p.reflection.proud.trim() && p.reflection.hard.trim()) };
  const go = (id: PblStage) => { patch({ stage: id }); if (!wide) setPane(id === 'build' ? 'code' : 'steps'); };
  const badLine = runner.logs.findLast((l) => l.kind === 'error')?.line;
  const check = () => { runner.run(true); if (wide) setSide('page'); };
  const finish = () => { patch({ finishedAt: p.finishedAt ?? Date.now() }); setReport(true); };

  const work = (
    <div className="h-full space-y-5 overflow-y-auto scroll-thin p-4 sm:p-5">
      <header><h2 className="text-lg font-semibold">{t(stage.name)}</h2><p className="text-sm text-muted-foreground">{t(stage.note)}</p></header>
      {stage.id === 'discover' && <><p className="border-s-2 border-project ps-3 leading-relaxed">{t(p.brief)}</p>{template.questions.map((q, i) => <div key={q} className="space-y-1.5"><Label htmlFor={`d${i}`} className="leading-snug">{t(q)}</Label><Textarea id={`d${i}`} rows={2} value={p.discover[i] ?? ''} onChange={(e) => patch((o) => ({ discover: template.questions.map((_, k) => (k === i ? e.target.value : o.discover[k] ?? '')) }))} /></div>)}</>}
      {stage.id === 'plan' && <ul className="space-y-1">{p.plan.map((x) => <li key={x.id}><label className="flex min-h-11 items-start gap-3 rounded-md px-2 py-2.5 hover:bg-accent"><Checkbox checked={x.done} onCheckedChange={(v) => patch((o) => ({ plan: o.plan.map((y) => (y.id === x.id ? { ...y, done: v === true } : y)) }))} className="mt-0.5" /><span className={cn('text-[15px] leading-snug', x.done && 'text-muted-foreground line-through')}>{t(x.text)}</span></label></li>)}</ul>}
      {stage.id === 'build' && <><p className="border-s-2 border-project ps-3 leading-relaxed">{t(p.brief)}</p><div><h3 className="mb-1 text-sm font-medium">{t('Next in your plan')}</h3><p className="text-[15px]">{t(p.plan.find((x) => !x.done)?.text ?? 'Every step is ticked. Go to Check.')}</p></div><p className="text-sm text-muted-foreground">{t('If something breaks, read the console first. Then ask the mentor.')}</p></>}
      {stage.id === 'check' && (
        <>
          <Button onClick={check} className="bg-[#15803d] text-white hover:bg-[#166534]">{t('Run the checks')}</Button>
          <ul className="divide-y rounded-lg border">
            {p.checks.map((c) => { const r = runner.results?.find((x) => x.id === c.id); const ok = p.passed.includes(c.id); const no = r && !r.ok; return <li key={c.id} className="flex gap-3 p-3 text-[15px]"><span className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border', ok && 'border-good bg-good text-white', no && 'border-warn text-warn-text')}>{ok ? <CheckIcon className="size-3.5" aria-label={t('Pass')} /> : no ? <XIcon className="size-3.5" aria-label={t('Not yet')} /> : null}</span><div className="min-w-0"><p>{t(c.label)}</p>{no && r.why && <p dir="ltr" className="font-mono text-xs break-words text-muted-foreground">{r.why}</p>}</div></li>; })}
          </ul>
          {!!runner.results?.some((r) => !r.ok) && <Button variant="outline" onClick={() => (wide ? setSide('mentor') : setPane('mentor'))}>{t('Ask the mentor for a hint')}</Button>}
        </>
      )}
      {stage.id === 'reflect' && <>{([['proud', 'What are you proud of?'], ['hard', 'What was the hardest part, and how did you get past it?'], ['next', 'What would you add next?']] as const).map(([k, q]) => <div key={k} className="space-y-1.5"><Label htmlFor={k} className="leading-snug">{t(q)}</Label><Textarea id={k} rows={3} value={p.reflection[k]} onChange={(e) => patch((o) => ({ reflection: { ...o.reflection, [k]: e.target.value } }))} /></div>)}{!done.check && <p className="text-sm text-warn-text">{t('Some checks do not pass yet. You can still save your report.')}</p>}<Button onClick={finish} className="bg-[#15803d] text-white hover:bg-[#166534]"><FileTextIcon /> {t('Make my project card')}</Button></>}
      {at < STAGES.length - 1 && <div className="border-t pt-4"><Button variant={done[stage.id] ? 'default' : 'outline'} onClick={() => go(STAGES[at + 1].id)}>{t('Go to {stage}', { stage: t(STAGES[at + 1].name) })}</Button></div>}
    </div>
  );
  const content = p.files.find((f) => f.name === file) ?? p.files[0];
  const code = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-1 border-b px-2">
        <div role="tablist" aria-label={t('Files')} className="flex flex-1 gap-1 overflow-x-auto scroll-thin">{p.files.map((f) => <button key={f.name} role="tab" type="button" aria-selected={f.name === content.name} onClick={() => setFile(f.name)} className="h-8 rounded-md px-3 font-mono text-[13px] whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-selected:bg-accent aria-selected:text-foreground max-md:h-11">{f.name}</button>)}</div>
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={t('Start this file again')} title={t('Start this file again')}><RotateCcwIcon /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => { const old = p.files; patch({ files: old.map((f) => (f.name === content.name ? { ...f, content: template.files.find((x) => x.name === f.name)?.content ?? f.content } : f)) }); toast(t('{file} is back to the start', { file: content.name }), { action: { label: t('Undo'), onClick: () => patch({ files: old }) } }); }}>{t('Put {file} back to the start', { file: content.name })}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
      </div>
      <CodeEditor key={content.name} value={content.content} lang={LANG[content.name.split('.').pop()!] ?? 'javascript'} label={content.name} badLine={content.name === 'script.js' ? badLine : undefined} onChange={(v) => patch((o) => ({ files: o.files.map((f) => (f.name === content.name ? { ...f, content: v } : f)) }))} />
    </div>
  );
  const page = <Preview runner={runner} title={t(p.title)} />;
  const mentor = <Mentor project={p} logs={runner.logs} onChat={(fn) => patch((o) => ({ chat: fn(o.chat) }))} />;
  return (
    <div className="flex h-dvh flex-col bg-workspace">
      <header className="dark flex h-13 shrink-0 items-center gap-1 bg-night px-2 text-foreground sm:px-3">
        <Button variant="ghost" size="icon-sm" asChild><Link href="/pbl-v3" aria-label={t('Back to projects')}><ArrowLeftIcon className="rtl:rotate-180" /></Link></Button>
        <h1 className="min-w-0 flex-1 truncate px-1 text-sm font-semibold">{t(p.title)}</h1>
        {done.reflect && <Button variant="outline" size="sm" className="max-sm:hidden" onClick={() => setReport(true)}><FileTextIcon /> {t('Project card')}</Button>}
        <CalculatorButton /><LanguageMenu /><span className="max-sm:hidden"><ThemeButton /></span>
      </header>
      <nav aria-label={t('Project steps')} className="shrink-0 overflow-x-auto scroll-thin border-b bg-background">
        <ol className="mx-auto flex w-max items-center gap-1 px-2 py-2">
          {STAGES.map((s, i) => <li key={s.id}><button type="button" onClick={() => go(s.id)} aria-current={s.id === p.stage ? 'step' : undefined} className="flex h-9 items-center gap-2 rounded-full pe-4 ps-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=step]:bg-project-soft aria-[current=step]:text-project-text max-md:h-11"><span className={cn('grid size-6 place-items-center rounded-full border text-xs tabular-nums', done[s.id] && 'border-[#15803d] bg-[#15803d] text-white')}>{done[s.id] ? <CheckIcon className="size-3.5" aria-label={t('Done')} /> : i + 1}</span>{t(s.name)}</button></li>)}
        </ol>
      </nav>
      {wide ? (
        <div className="grid min-h-0 flex-1 grid-cols-[300px_minmax(0,1fr)_minmax(340px,34%)] gap-px bg-border">
          <section aria-label={t(stage.name)} className="min-h-0 bg-background">{work}</section>
          <section aria-label={t('Code')} className="min-h-0 bg-background">{code}</section>
          <Tabs value={side} onValueChange={setSide} className="min-h-0 gap-0 bg-background">
            <TabsList className="mx-3 mt-2 mb-2 w-auto self-stretch"><TabsTrigger value="page">{t('Page and console')}</TabsTrigger><TabsTrigger value="mentor">{t('Mentor')}</TabsTrigger></TabsList>
            <TabsContent value="page" forceMount className="min-h-0 border-t data-[state=inactive]:hidden">{page}</TabsContent>
            <TabsContent value="mentor" className="min-h-0 border-t">{mentor}</TabsContent>
          </Tabs>
        </div>
      ) : (
        <Tabs value={pane} onValueChange={setPane} className="min-h-0 flex-1 gap-0 bg-background">
          <TabsContent value="steps" className="min-h-0">{work}</TabsContent>
          <TabsContent value="code" className="min-h-0">{code}</TabsContent>
          <TabsContent value="page" forceMount className="min-h-0 data-[state=inactive]:hidden">{page}</TabsContent>
          <TabsContent value="mentor" className="min-h-0">{mentor}</TabsContent>
          <TabsList variant="line" className="grid h-auto w-full shrink-0 grid-cols-4 border-t safe-bottom">{[['steps', 'Steps'], ['code', 'Code'], ['page', 'Page'], ['mentor', 'Mentor']].map(([v, n]) => <TabsTrigger key={v} value={v} className="h-12">{t(n)}</TabsTrigger>)}</TabsList>
        </Tabs>
      )}
      <Report project={p} open={report} setOpen={setReport} />
    </div>
  );
}
