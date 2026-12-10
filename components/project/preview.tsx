'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlayIcon, Trash2Icon } from 'lucide-react';
import type { Project } from '@/types';
import { Button } from '@/components/ui/button';
import { useT } from '@/lib/i18n';
import { askChecks, buildPage, type CheckResult, type FrameMessage } from '@/lib/project/frame';

export interface Entry { kind: 'log' | 'warn' | 'error'; text: string; line?: number }
export interface Runner {
  html: string;
  runId: string;
  logs: Entry[];
  results: CheckResult[] | null;
  /** Reloads the page with the newest code; with `check`, also runs the checks. */
  run: (check?: boolean) => void;
  clear: () => void;
  frame: React.RefObject<HTMLIFrameElement | null>;
}
export function useRunner(project: Pick<Project, 'files' | 'checks'>, onChecked: (r: CheckResult[]) => void): Runner {
  const frame = useRef<HTMLIFrameElement>(null);
  const [page, setPage] = useState({ files: project.files, id: 'first' });
  const [logs, setLogs] = useState<Entry[]>([]);
  const [results, setResults] = useState<CheckResult[] | null>(null);
  const wants = useRef(false);
  const latest = useRef({ project, onChecked });
  useEffect(() => { latest.current = { project, onChecked }; });
  const { html, before } = useMemo(() => buildPage(page.files, page.id), [page]);
  useEffect(() => {
    let timer = 0;
    const finish = (r: CheckResult[]) => { clearTimeout(timer); setResults(r); latest.current.onChecked(r); };
    const on = (e: MessageEvent<FrameMessage>) => {
      const m = e.data;
      if (e.source !== frame.current?.contentWindow || m?.source !== 'my-school-project' || m.run !== page.id) return;
      if (m.type === 'log') setLogs((l) => [...l.slice(-99), { kind: m.kind, text: m.text, line: m.line && m.line > before ? m.line - before : undefined }]);
      if (m.type === 'checked') finish(m.results);
      if (m.type === 'ready' && wants.current) {
        wants.current = false;
        const { checks } = latest.current.project;
        frame.current?.contentWindow?.postMessage(askChecks(checks), '*');
        timer = window.setTimeout(() => finish(checks.map((c) => ({ id: c.id, ok: false, why: 'The page did not answer.' }))), 6000);
      }
    };
    addEventListener('message', on);
    return () => { removeEventListener('message', on); clearTimeout(timer); };
  }, [page.id, before]);
  const run = useCallback((check = false) => {
    wants.current = check;
    setLogs([]);
    setResults(null);
    setPage({ files: latest.current.project.files, id: String(Date.now()) });
  }, []);
  return { html, runId: page.id, logs, results, run, clear: () => setLogs([]), frame };
}
export function Preview({ runner, title }: { runner: Runner; title: string }) {
  const t = useT();
  const errors = runner.logs.filter((l) => l.kind === 'error').length;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3"><h2 className="flex-1 text-sm font-medium">{t('Your page')}</h2><Button size="sm" variant="outline" onClick={() => runner.run()}><PlayIcon /> {t('Run')}</Button></div>
      <iframe key={runner.runId} ref={runner.frame} srcDoc={runner.html} sandbox="allow-scripts" title={title} className="min-h-0 w-full flex-1 border-0 bg-white" />
      <div className="flex h-[34%] min-h-32 shrink-0 flex-col border-t">
        <div className="flex h-9 shrink-0 items-center gap-2 px-3 text-sm"><h3 className="flex-1 font-medium">{t('Console')} {errors > 0 && <span className="text-destructive tabular-nums">{t('Errors: {n}', { n: errors })}</span>}</h3><Button variant="ghost" size="icon-xs" onClick={runner.clear} disabled={!runner.logs.length} aria-label={t('Clear the console')}><Trash2Icon /></Button></div>
        <ul dir="ltr" aria-live="polite" className="flex-1 overflow-y-auto scroll-thin px-3 pb-2 font-mono text-[13px] leading-relaxed">
          {!runner.logs.length && <li className="font-sans text-muted-foreground">{t('Messages from console.log and errors show here.')}</li>}
          {runner.logs.map((l, i) => <li key={i} className={l.kind === 'error' ? 'text-destructive' : l.kind === 'warn' ? 'text-warn-text' : ''}>{l.text}{l.line ? <span className="text-muted-foreground"> script.js:{l.line}</span> : null}</li>)}
        </ul>
      </div>
    </div>
  );
}
