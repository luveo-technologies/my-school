'use client';
import { useId, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { cn } from 'cn';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { statementTex } from '@/lib/math/diagnose';
import { parseStatement } from '@/lib/math/parse';
import { useT } from '@/lib/i18n';
import { Tex } from './math-text';

const KEYS = ['+', '−', '×', '/', '=', '²', '√(', '(', ')', '<', '>', '≤', '≥'];

function insert(el: HTMLInputElement | HTMLTextAreaElement, text: string, onChange: (v: string) => void) {
  const from = el.selectionStart ?? el.value.length;
  const to = el.selectionEnd ?? from;
  onChange(el.value.slice(0, from) + text + el.value.slice(to));
  requestAnimationFrame(() => {
    el.focus();
    el.setSelectionRange(from + text.length, from + text.length);
  });
}
export function MathKeys({ target, onChange, className }: { target: RefObject<HTMLInputElement | HTMLTextAreaElement | null>; onChange: (v: string) => void; className?: string }) {
  const t = useT();
  return (
    <div className={cn('flex gap-1 overflow-x-auto scroll-thin pb-1', className)} dir="ltr" role="group" aria-label={t('Maths keys')}>
      {KEYS.map((k) => (
        <button key={k} type="button" onClick={() => target.current && insert(target.current, k, onChange)} className="h-9 min-w-9 shrink-0 rounded-md border bg-card px-2 font-mono text-base hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none max-md:h-11 max-md:min-w-11">
          {k.replace('√(', '√')}
        </button>
      ))}
    </div>
  );
}

/** One line of maths with a live picture of how the app reads it. */
export function MathInput({ value, onChange, onEnter, label, invalid, className, keys = true }: { value: string; onChange: (v: string) => void; onEnter?: () => void; label: ReactNode; invalid?: boolean; className?: string; keys?: boolean }) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const read = value.trim() ? parseStatement(value) : null;
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onEnter?.();
    }
  };
  return (
    <div className={cn('space-y-2', className)}>
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <Input ref={ref} id={id} dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} aria-invalid={invalid} autoComplete="off" autoCapitalize="off" spellCheck={false} inputMode="text" className="font-mono text-base" />
      {keys && <MathKeys target={ref} onChange={onChange} />}
      <div className={cn('text-muted-foreground empty:hidden', keys && 'min-h-7 empty:block')} aria-hidden>{read && /[/^²√*×]|frac/.test(value) && <Tex tex={statementTex(read)} />}</div>
    </div>
  );
}

/** Several lines, one step on each, on squared paper. */
export function WorkingInput({ value, onChange, label, rows = 5 }: { value: string; onChange: (v: string) => void; label: string; rows?: number }) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <Textarea ref={ref} id={id} dir="ltr" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} autoCapitalize="off" className="squared min-h-0 resize-y py-0 pl-6 font-mono text-base leading-6 dark:bg-paper md:text-base" style={{ backgroundAttachment: 'local', paddingTop: 0, minHeight: rows * 24 + 2 }} />
      <MathKeys target={ref} onChange={onChange} />
    </div>
  );
}
