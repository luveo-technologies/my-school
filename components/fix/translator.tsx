'use client';
import { useMemo, useState } from 'react';
import { CheckCircle2Icon, RotateCcwIcon, XIcon } from 'lucide-react';
import { cn } from 'cn';
import type { Envelope, TranslationResult } from '@/types';
import { MicButton } from '@/components/app/mic-button';
import { Rich, Tex } from '@/components/maths/math-text';
import { VerifyBadge } from '@/components/maths/verify-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { translateProblem } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { statementTex } from '@/lib/math/diagnose';
import { parseStatement } from '@/lib/math/parse';
import { sameSolutions, solve } from '@/lib/math-verify';
import { log, logOutput } from '@/lib/research';
import { CHIP } from './start-kit';
import { MadeBy, Section } from './shared';

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Two equations match when they say the same thing, in any order. */
function sameEquation(a: string, b: string): boolean {
  const [x, y] = [parseStatement(a), parseStatement(b)];
  if (!x || !y) return false;
  const [p, q] = [solve(x), solve(y)];
  if (p && q) return sameSolutions(p, q);
  const flat = (s: string) => s.replace(/\s|\*/g, '').split('=').map((side) => side.replace(/(?<=.)-/g, '+-').split('+').sort().join('+')).sort().join('=');
  return flat(a) === flat(b);
}
export function Translator() {
  const t = useT();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<(Envelope<TranslationResult> & { warning?: string }) | null>(null);
  const [built, setBuilt] = useState<{ tile: string; id: number }[]>([]);
  const [found, setFound] = useState<string[]>([]);
  const [note, setNote] = useState<'wrong' | 'again' | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [tries, setTries] = useState(0);
  const [show, setShow] = useState(false);
  const go = async (q = text) => {
    setBusy(true);
    setError('');
    try {
      const r = await translateProblem(q.trim());
      setResult(r); setBuilt([]); setFound([]); setNote(null); setTries(0); setShow(false);
      log({ tool: 'translator', action: 'open', topic: 'word-problems', verification: r.verification.status, note: q });
      logOutput('translator', 'word-problems', q, `${r.data.equations.join('\n')}\n${r.data.steps.join('\n')}`, r);
    } catch (e) { setError(e instanceof Error ? t(e.message) : t('Something went wrong. Try again.')); }
    setBusy(false);
  };
  const line = tidy(built.map((b) => b.tile).join(' '));
  const reads = useMemo(() => (line ? parseStatement(line) : null), [line]);
  if (!result)
    return (
      <div className="space-y-4">
        <div className="space-y-2"><Label htmlFor="story">{t('The word problem')}</Label><Textarea id="story" rows={4} value={text} onChange={(e) => setText(e.target.value)} className="text-base md:text-base" /></div>
        {error && <Alert variant="destructive"><AlertTitle>{t('That did not work')}</AlertTitle><AlertDescription>{t(error)}</AlertDescription></Alert>}
        <div className="flex gap-2"><Button size="lg" onClick={() => void go()} disabled={busy || text.trim().length < 12}>{busy && <Spinner />}{t('Turn it into maths')}</Button><MicButton onText={(v) => setText((q) => (q ? `${q} ${v}` : v))} /></div>
      </div>
    );
  const d = result.data;
  const all = d.equations.length > 0 && found.length === d.equations.length;
  const add = (tile: string, at = built.length) => { setNote(null); setBuilt((b) => [...b.slice(0, at), { tile, id: Date.now() + Math.random() }, ...b.slice(at)]); };
  const check = () => {
    const hit = d.equations.find((e) => sameEquation(line, e));
    const again = hit && found.includes(hit);
    log({ tool: 'translator', action: hit ? 'equation-right' : 'equation-wrong', topic: 'word-problems', retries: tries, note: line });
    setTries(tries + 1);
    if (!hit || again) return setNote(again ? 'again' : 'wrong');
    setFound([...found, hit]);
    setBuilt([]);
    setNote(null);
  };
  return (
    <div className="space-y-9">
      <Section title={t('What each part tells you')}>
        <p className="rounded-2xl border bg-card p-4 text-[17px] leading-[2.1] sm:p-5">{d.chips.map((c, i) => <span key={i} title={c.role === 'context' ? undefined : t(c.role === 'given' ? 'GIVEN' : 'ASKED')} className={cn(c.role !== 'context' && 'rounded-md border box-decoration-clone px-1.5 py-0.5', CHIP[c.role])}>{c.text}</span>).flatMap((x, i) => (i ? [' ', x] : [x]))}</p>
        <p className="flex flex-wrap gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border border-good/50 bg-good-soft" /> {t('Given')}</span><span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border border-warn/60 bg-warn-soft" /> {t('Asked')}</span></p>
      </Section>
      {d.note && !d.equations.length ? <Alert><AlertTitle>{t('I could not turn this one into an equation')}</AlertTitle><AlertDescription>{t(d.note)}</AlertDescription></Alert> : (
        <>
          <Section title={t('Give names to what you do not know')}><ul className="space-y-1.5">{d.variables.map((v) => <li key={v.symbol} className="flex items-baseline gap-2.5"><Tex tex={v.symbol} className="text-lg text-brand" /><span>= <Rich text={v.meaning} plain /></span></li>)}</ul></Section>
          <Section title={d.equations.length > 1 ? t('Build the {n} equations', { n: d.equations.length }) : t('Build the equation')} aside={<span className="text-sm text-muted-foreground tabular-nums">{found.length} / {d.equations.length}</span>}>
            {found.map((f) => <p key={f} className="flex items-center gap-2 text-lg"><CheckCircle2Icon className="size-5 text-good-text" /> <Tex tex={statementTex(parseStatement(f)!)} /></p>)}
            {!all && (
              <>
                <div dir="ltr" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const tile = e.dataTransfer.getData('text/plain'); if (tile && drag === null) add(tile); setDrag(null); }} className={cn('squared flex min-h-16 flex-wrap items-center gap-1.5 rounded-2xl border-2 border-dashed p-3', note === 'wrong' && 'border-warn')} aria-label={t('Your equation')}>
                  {!built.length && <span className="px-1 text-sm text-muted-foreground">{t('Tap the pieces, or drag them here')}</span>}
                  {built.map((b, i) => <button key={b.id} type="button" draggable onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(null)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); if (drag !== null) { const next = [...built]; next.splice(i, 0, ...next.splice(drag, 1)); setBuilt(next); } else add(e.dataTransfer.getData('text/plain'), i); setDrag(null); }} onClick={() => setBuilt(built.filter((x) => x.id !== b.id))} aria-label={t('Remove {name}', { name: b.tile })} className="inline-flex h-11 min-w-11 items-center justify-center rounded-lg border border-brand/50 bg-brand-soft px-3 font-mono text-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">{b.tile}</button>)}
                </div>
                <div dir="ltr" className="flex flex-wrap gap-1.5">{d.tiles.map((tile, i) => <button key={i} type="button" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', tile)} onClick={() => add(tile)} className="inline-flex h-11 min-w-11 cursor-grab items-center justify-center rounded-lg border bg-card px-3 font-mono text-lg outline-none hover:border-brand/50 focus-visible:ring-2 focus-visible:ring-ring">{tile}</button>)}</div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button onClick={check} disabled={!reads || reads.kind !== 'equation'}>{t('Check')}</Button><Button variant="ghost" onClick={() => { setBuilt([]); setNote(null); }} disabled={!built.length}>{t('Clear')}</Button>
                  <p role="status" className="flex items-center gap-1.5 text-sm text-warn-text">{note === 'wrong' && <><XIcon className="size-4" /> {t('Not yet. Read one GIVEN part and write only that.')}</>}{note === 'again' && t('You already have that one. Now use the other GIVEN part.')}</p>
                  {tries >= 2 && !show && <Button variant="outline" size="sm" onClick={() => { setShow(true); setFound(d.equations); }}>{t('Show me')}</Button>}
                </div>
              </>
            )}
          </Section>
          {all && <Section title={t('Now solve it')} aside={<VerifyBadge value={result.verification} />}><details className="rounded-2xl border bg-card px-4" open={show}><summary className="flex min-h-12 cursor-pointer items-center font-medium">{t('Try it on paper, then compare')}</summary><ol className="list-decimal space-y-1.5 ps-5 pb-4">{d.steps.map((s, i) => <li key={i} className="marker:text-muted-foreground"><div className="overflow-x-auto scroll-thin"><Rich text={s} /></div></li>)}</ol></details></Section>}
        </>
      )}
      <div className="space-y-3"><Button variant="outline" onClick={() => { setResult(null); setText(''); }}><RotateCcwIcon /> {t('Another problem')}</Button><MadeBy engine={result.engine} warning={result.warning} /></div>
    </div>
  );
}
