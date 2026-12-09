'use client';
/** Write a little code in the lesson, run it next to the code, and see at once which checks pass. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckIcon, LightbulbIcon, PlayIcon, RotateCcwIcon, WandSparklesIcon, XIcon } from 'lucide-react';
import { cn } from 'cn';
import type { CodeContent, Scene } from '@/types';
import { Rich } from '@/components/maths/math-text';
import { CodeEditor } from '@/components/project/code-editor';
import { useRunner } from '@/components/project/preview';
import { Button } from '@/components/ui/button';
import { useT } from '@/lib/i18n';
import { toneVar } from '@/lib/tone';
import type { CheckResult } from '@/lib/project/frame';
import { log } from '@/lib/research';
import { useLibrary } from '@/stores/library';

const STYLE = 'body { font: 16px/1.55 system-ui, sans-serif; margin: 16px; color: #141a3c; background: #fff; }\np { margin: 0 0 8px; }\nbutton, input { font: inherit; min-height: 40px; padding: 0 12px; margin: 0 6px 8px 0; border: 1px solid #c9c5d4; border-radius: 8px; background: #fff; }\nbutton { cursor: pointer; background: #e3e9ff; }';
export const codeFiles = (c: Pick<CodeContent, 'page' | 'starter' | 'draft'>) => [{ name: 'index.html', content: c.page }, { name: 'style.css', content: STYLE }, { name: 'script.js', content: c.draft ?? c.starter }];

export function CodePage({ scene, content, courseId, onChange }: { scene: Scene; content: CodeContent; courseId: string; onChange?: () => void }) {
  const t = useT();
  const [text, setText] = useState(content.draft ?? content.starter);
  const [hints, setHints] = useState(0);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(!!content.done);
  const saved = useRef({ text, done });
  const files = useMemo(() => codeFiles({ ...content, draft: text }), [content, text]);
  // Saved a moment after typing stops, and when the student leaves the page.
  const latest = useRef({ text, done, scene, content });
  useEffect(() => { latest.current = { text, done, scene, content }; });
  const save = useCallback(() => {
    const now = latest.current;
    if (saved.current.text === now.text && saved.current.done === now.done) return;
    saved.current = { text: now.text, done: now.done };
    void useLibrary.getState().patchScene(courseId, { ...now.scene, content: { ...now.content, draft: now.text, done: now.done } });
  }, [courseId]);
  useEffect(() => { const timer = setTimeout(save, 900); return () => clearTimeout(timer); }, [text, done, save]);
  useEffect(() => save, [save]);

  const result = useRef<HTMLDivElement>(null);
  const onChecked = useCallback((r: CheckResult[]) => {
    // On a narrow screen the checks are below the code.
    result.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    const all = r.every((x) => x.ok);
    if (all) setDone(true);
    log({ tool: 'project', action: all ? 'checks-pass' : 'checks-fail', topic: scene.topic });
  }, [scene.topic]);
  const runner = useRunner({ files, checks: content.checks }, onChecked);
  const error = runner.logs.findLast((l) => l.kind === 'error');
  const passed = runner.results?.every((r) => r.ok);
  const prints = runner.logs.filter((l) => l.kind !== 'error').slice(-20);

  return (
    <div className="@container size-full overflow-y-auto scroll-thin bg-paper">
      <div className="flex min-h-full flex-col @2xl:h-full">
      <div style={toneVar('sky')} className={cn('sticky top-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5', passed ? 'bg-good-soft' : 'on-cover')}>
        <p className="min-w-0 flex-1 basis-60 text-[15px]" aria-live="polite">{passed ? <span className="font-semibold">{t('Every check passes')}</span> : <Rich text={content.goal} plain />}{!passed && runner.results && <span className="block text-sm font-medium text-warn-text">{t('{n} of {total} checks pass', { n: runner.results.filter((r) => r.ok).length, total: runner.results.length })}</span>}</p>
        <div className="flex gap-1">
          {onChange && <Button variant="ghost" size="sm" onClick={onChange}><WandSparklesIcon /> {t('Change it')}</Button>}
          <Button variant="ghost" size="icon-sm" aria-label={t('Start again')} title={t('Start again')} onClick={() => { setText(content.starter); setHints(0); setShown(false); }}><RotateCcwIcon /></Button>
          <Button size="sm" onClick={() => runner.run(true)}><PlayIcon /> {t('Run')}</Button>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 @2xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section aria-label={t('Code')} className="flex min-h-72 min-w-0 flex-col @2xl:min-h-0 @2xl:border-e">
          <CodeEditor value={text} onChange={setText} lang="javascript" label={t('Code')} badLine={error?.line} />
        </section>
        <section aria-label={t('Your page')} className="flex min-h-0 min-w-0 flex-col max-@2xl:border-t">
          <iframe key={runner.runId} ref={runner.frame} srcDoc={runner.html} sandbox="allow-scripts" title={t('Your page')} className="min-h-44 w-full flex-1 border-0 bg-white" />
          <div ref={result} className="max-h-[55%] space-y-3 border-t p-4 text-[15px] max-@2xl:max-h-none @2xl:overflow-y-auto scroll-thin">
            {error && <p dir="ltr" role="alert" className="font-mono text-[13px] break-words text-destructive">{error.text}{error.line ? ` (${t('line {n}', { n: error.line })})` : ''}</p>}
            {prints.length > 0 && <ul dir="ltr" className="font-mono text-[13px]">{prints.map((l, i) => <li key={i}>{l.text}</li>)}</ul>}
            <ul className="space-y-2">
              {content.checks.map((c) => { const r = runner.results?.find((x) => x.id === c.id); return <li key={c.id} className="flex gap-2.5"><span className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border', r?.ok && 'border-good bg-good text-white', r && !r.ok && 'border-warn text-warn-text')}>{r?.ok ? <CheckIcon className="size-3.5" aria-label={t('Pass')} /> : r ? <XIcon className="size-3.5" aria-label={t('Not yet')} /> : null}</span><span className="bidi min-w-0">{t(c.label)}</span></li>; })}
            </ul>
            {hints > 0 && <ol className="space-y-1.5 border-s-2 border-warn ps-3">{content.hints.slice(0, hints).map((h) => <li key={h} className="bidi">{t(h)}</li>)}</ol>}
            <div className="flex flex-wrap gap-2">
              {hints < 3 && <Button variant="outline" size="sm" onClick={() => { setHints(hints + 1); log({ tool: 'project', action: `hint-${hints + 1}`, topic: scene.topic }); }}><LightbulbIcon /> {hints ? t('Another hint') : t('Hint')}</Button>}
              {(hints === 3 || done) && <Button variant="outline" size="sm" aria-expanded={shown} onClick={() => setShown(!shown)}>{shown ? t('Hide the answer') : t('Show one good answer')}</Button>}
            </div>
            {shown && <pre dir="ltr" className="overflow-x-auto rounded-lg border bg-card p-3 font-mono text-[13px] leading-relaxed">{content.solution}</pre>}
          </div>
        </section>
      </div>
      </div>
    </div>
  );
}
