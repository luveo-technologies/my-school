'use client';
import katex from 'katex';
import { Fragment, useMemo, type ReactNode } from 'react';
import { cn } from 'cn';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { findTerm, TERM_PATTERN, type Term } from '@/lib/content/glossary';
import { useSettings } from '@/stores/settings';

/** A formula wider than its box can be scrolled with the keyboard too. */
const reachable = (el: HTMLElement | null) => { if (el && el.scrollWidth > el.clientWidth) el.tabIndex = 0; };

export function Tex({ tex, block, className }: { tex: string; block?: boolean; className?: string }) {
  const html = useMemo(() => katex.renderToString(tex, { throwOnError: false, displayMode: block, strict: 'ignore' }), [tex, block]);
  return <span dir="ltr" ref={block ? reachable : undefined} className={cn(block && 'block max-w-full overflow-x-auto overflow-y-hidden scroll-thin py-1', className)} dangerouslySetInnerHTML={{ __html: html }} />;
}

function TermWord({ term, word, gloss }: { term: Term; word: string; gloss: boolean }) {
  return (
    <Popover>
      <PopoverTrigger className="cursor-help rounded-sm underline decoration-brand/40 decoration-dotted decoration-2 underline-offset-4 outline-none hover:decoration-brand focus-visible:ring-2 focus-visible:ring-ring">
        {word}
        {gloss && <span lang="si" className="text-brand"> ({term.si})</span>}
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-2 text-sm" align="start">
        <p className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-semibold">{term.en}</span>
          <span lang="si" className="font-medium text-brand">{term.si}</span>
        </p>
        <p>{term.meaning}</p>
        <p lang="si" className="text-muted-foreground">{term.meaningSi}</p>
        <p className="rounded-md bg-muted px-2.5 py-1.5"><Rich text={term.example} plain /></p>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Lesson text: $maths$, **bold**, and tappable maths words.
 * In Mixed mode the first use of each word also shows its Sinhala meaning.
 */
export function Rich({ text, plain, skip, className }: { text: string; plain?: boolean; skip?: ReadonlySet<string>; className?: string }) {
  const locale = useSettings((s) => s.locale);
  const parts = useMemo(() => {
    const seen = new Set(skip);
    const words = (part: string, key: string): ReactNode[] => {
      if (plain || locale === 'ta' || locale === 'ar') return [part];
      return part.split(TERM_PATTERN).map((piece, i) => {
        const term = i % 2 ? findTerm(piece) : undefined;
        if (!term) return <Fragment key={`${key}-${i}`}>{piece}</Fragment>;
        const first = !seen.has(term.id);
        seen.add(term.id);
        return first ? <TermWord key={`${key}-${i}`} term={term} word={piece} gloss={locale === 'mixed'} /> : <Fragment key={`${key}-${i}`}>{piece}</Fragment>;
      });
    };
    return text.split(/(\$[^$]+\$|\*\*[^*]+\*\*)/).map((part, i) => {
      if (part.length > 2 && part.startsWith('$') && part.endsWith('$')) return <Tex key={i} tex={part.slice(1, -1)} />;
      if (part.startsWith('**')) return <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>;
      return <Fragment key={i}>{words(part, String(i))}</Fragment>;
    });
  }, [text, plain, skip, locale]);
  return <span className={className}>{parts}</span>;
}

/** Words already explained by earlier blocks, so the gloss shows once per page. */
export function termsIn(texts: string[]): Set<string> {
  const found = new Set<string>();
  for (const text of texts) for (const m of text.replace(/\$[^$]*\$/g, ' ').matchAll(TERM_PATTERN)) found.add(findTerm(m[0])!.id);
  return found;
}
