'use client';
import { useRef, type KeyboardEvent } from 'react';
import { CodeBlock } from '@/components/classroom/code-block';

const TEXT = 'px-0 py-3 text-[14px] leading-[22px] whitespace-pre font-mono [tab-size:2]';
/** A plain text box over highlighted code. Light enough for a phone, and the keyboard works as usual. */
export function CodeEditor({ value, onChange, lang, label, badLine }: { value: string; onChange: (v: string) => void; lang: string; label: string; badLine?: number }) {
  const area = useRef<HTMLTextAreaElement>(null);
  const lines = value.split('\n').length;
  const longest = Math.max(20, ...value.split('\n').map((l) => l.length)) + 4;
  const insert = (text: string) => { area.current?.focus(); document.execCommand('insertText', false, text); };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const { selectionStart: at, selectionEnd: end } = e.currentTarget;
    const line = value.slice(value.lastIndexOf('\n', at - 1) + 1, at);
    if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      insert('  ');
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      insert(`\n${line.match(/^\s*/)![0]}${/[{([]\s*$/.test(line) ? '  ' : ''}`);
    } else if (e.key === '}' && at === end && line && !line.trim() && line.length >= 2) {
      e.preventDefault();
      e.currentTarget.setSelectionRange(at - 2, at);
      insert('}');
    } else if (e.key === 'Escape') e.currentTarget.blur();
  };
  return (
    <div dir="ltr" className="min-h-0 flex-1 overflow-auto scroll-thin bg-paper">
      <div className="flex min-h-full w-max min-w-full">
        <div aria-hidden className="sticky start-0 z-10 shrink-0 border-e bg-paper py-3 pe-3 ps-3 text-end font-mono text-xs leading-[22px] text-muted-foreground select-none">{Array.from({ length: lines }, (_, i) => <div key={i} className={badLine === i + 1 ? 'rounded-sm bg-warn-soft px-1 font-semibold text-warn-text' : 'px-1'}>{i + 1}</div>)}</div>
        <div className="relative flex-1 ps-3" style={{ minWidth: `${longest}ch` }}>
          <CodeBlock code={`${value}\n`} lang={lang} className={`${TEXT} !overflow-visible [&_pre]:m-0 [&_pre]:!p-0`} />
          <textarea ref={area} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKey} aria-label={label} aria-description="Press Escape to leave the editor, then Tab to move on." spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" wrap="off" className={`${TEXT} absolute inset-0 size-full resize-none overflow-hidden bg-transparent ps-3 text-transparent caret-foreground outline-none selection:bg-brand/25`} />
        </div>
      </div>
    </div>
  );
}
