'use client';
import { useMemo, useState } from 'react';
import { SearchIcon } from 'lucide-react';
import { FormulaCard } from '@/components/maths/formula-card';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { FORMULAS } from '@/lib/content/formulas';
import { useT } from '@/lib/i18n';
import { useLearning } from '@/stores/learning';
import { useUi } from '@/stores/ui';

export const matches = (text: string, query: string) => query.toLowerCase().split(/\s+/).every((w) => text.toLowerCase().includes(w));

/** The Pocket as a side drawer, for use inside lessons. */
export function PocketSheet() {
  const t = useT();
  const open = useUi((s) => s.pocket);
  const pocket = useLearning((s) => s.pocket);
  const [query, setQuery] = useState('');
  const found = useMemo(() => {
    const list = query ? FORMULAS : pocket;
    return list.filter((f) => matches(`${f.name} ${f.when} ${f.topic}`, query));
  }, [pocket, query]);
  return (
    <Sheet open={open} onOpenChange={(v) => useUi.setState({ pocket: v })}>
      <SheetContent className="w-[min(100vw,440px)] gap-0 sm:max-w-none">
        <SheetHeader>
          <SheetTitle>{t('Formula Pocket')}</SheetTitle>
          <SheetDescription>{t('{n} saved. Search to look through all formulas.', { n: pocket.length })}</SheetDescription>
          <InputGroup className="mt-2"><InputGroupInput value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('Search formulas')} /><InputGroupAddon><SearchIcon /></InputGroupAddon></InputGroup>
        </SheetHeader>
        <div className="flex-1 space-y-4 overflow-y-auto scroll-thin px-4 pb-8">
          {found.map((f) => <FormulaCard key={f.id} card={f} />)}
          {!found.length && <p className="py-10 text-center text-sm text-muted-foreground">{query ? t('No formula matches that.') : t('Nothing saved yet. Press “Save to Pocket” on any formula in a lesson.')}</p>}
        </div>
      </SheetContent>
    </Sheet>
  );
}
