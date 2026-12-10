'use client';
import { useState } from 'react';
import { DeleteIcon } from 'lucide-react';
import { cn } from 'cn';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useT } from '@/lib/i18n';
import { showNumber } from '@/lib/math/algebra';
import { evaluate, parseExpression } from '@/lib/math/parse';
import { useSettings } from '@/stores/settings';
import { useUi } from '@/stores/ui';

const KEYS = ['(', ')', '√(', '²', '7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '=', '+'];

export function Calculator() {
  const t = useT();
  const open = useUi((s) => s.calculator);
  const exam = useSettings((s) => s.examMode);
  const [text, setText] = useState('');
  const [past, setPast] = useState<{ q: string; a: string }[]>([]);
  const value = (() => {
    const node = text.trim() ? parseExpression(text) : null;
    const v = node ? evaluate(node) : NaN;
    return Number.isFinite(v) ? v : null;
  })();
  const shown = value === null ? '' : String(Math.round(value * 1e10) / 1e10);
  const fraction = value !== null && !Number.isInteger(value) ? showNumber(value) : '';
  const press = (k: string) => {
    if (k !== '=') return setText((s) => s + k);
    if (value === null) return;
    setPast((p) => [{ q: text, a: shown }, ...p].slice(0, 4));
    setText(shown);
  };
  return (
    <Sheet open={open} onOpenChange={(calculator) => useUi.setState({ calculator })} modal={false}>
      <SheetContent side="right" className="w-[min(100vw,340px)] gap-0" onInteractOutside={(e) => e.preventDefault()}>
        <SheetHeader>
          <SheetTitle>{t('Calculator')}</SheetTitle>
          <SheetDescription>{exam ? t('Off while Exam mode is on. You can change that in Settings.') : t('You can also type here.')}</SheetDescription>
        </SheetHeader>
        {!exam && (
          <div className="space-y-3 px-4 pb-6" dir="ltr">
            <div className="rounded-lg border bg-muted/50 p-3 text-end">
              <ul className="space-y-0.5 text-xs text-muted-foreground">{[...past].reverse().map((p, i) => <li key={i} className="font-mono">{p.q} = {p.a}</li>)}</ul>
              <input aria-label={t('Calculation')} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && press('=')} className="w-full bg-transparent py-1 text-end font-mono text-xl outline-none" />
              <p className="min-h-6 font-mono text-sm text-muted-foreground" aria-live="polite">{shown && text !== shown ? `= ${shown}` : ''}{fraction && ` (${fraction})`}</p>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <button type="button" onClick={() => setText('')} className="col-span-2 h-12 rounded-lg border font-medium hover:bg-accent">{t('Clear')}</button>
              <button type="button" onClick={() => setText((s) => s.slice(0, -1))} aria-label={t('Delete')} className="col-span-2 grid h-12 place-items-center rounded-lg border hover:bg-accent"><DeleteIcon className="size-5" /></button>
              {KEYS.map((k) => (
                <button key={k} type="button" onClick={() => press(k)} className={cn('h-12 rounded-lg border font-mono text-lg hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none', /[÷×−+]/.test(k) && 'bg-brand-soft text-brand', k === '=' && 'border-primary bg-primary text-primary-foreground hover:bg-primary/90')}>{k.replace('√(', '√')}</button>
              ))}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
