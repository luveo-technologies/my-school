'use client';
import { useState } from 'react';
import { CheckIcon, ChevronsUpDownIcon, RefreshCwIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Spinner } from '@/components/ui/spinner';
import { isUnfiltered, type ModelInfo } from '@/lib/ai/model-list';
import { useT } from '@/lib/i18n';
import { loadModels, useModelList } from '@/lib/models';
import type { Service } from '@/stores/settings';

const money = (n: number) => `$${n < 1 ? Number(n.toPrecision(2)) : Number(n.toFixed(2))}`;

/** Chooses one of the models the key can use, or a name typed by hand. `none` says what happens when nothing is chosen; without it a model must be chosen. */
export function ModelPicker({ id, label, service, value, shown = '', none, onChange }: { id: string; label: string; service: Service; value: string; shown?: string; none?: string; onChange: (model: string) => void }) {
  const t = useT();
  const list = useModelList(service);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const name = typed.trim();
  const words = name.toLowerCase().split(/\s+/);
  const found = (list?.models ?? []).filter((m) => words.every((w) => m.id.toLowerCase().includes(w)));
  const choose = (model: string) => { onChange(model); setOpen(false); setTyped(''); };
  const row = (m: ModelInfo) => (
    <CommandItem key={m.id} value={m.id} onSelect={() => choose(m.id)} className="gap-2">
      <CheckIcon className={m.id === value ? '' : 'opacity-0'} /><span dir="ltr" className="min-w-0 flex-1 font-mono text-[13px] break-all">{m.id}</span>
      {m.price && <span dir="ltr" className="shrink-0 text-xs text-muted-foreground tabular-nums">{money(m.price[0])} / {money(m.price[1])}</span>}
    </CommandItem>
  );
  const current = value || shown;
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) void loadModels(service); }}>
      <PopoverTrigger asChild><Button id={id} variant="outline" role="combobox" aria-expanded={open} aria-label={`${label}: ${current || none || t('Choose a model')}`} className="w-full justify-between bg-transparent px-3 font-normal"><span dir="ltr" className={`truncate ${current ? 'font-mono text-sm' : 'text-muted-foreground'}`}>{current || none || t('Choose a model')}</span><ChevronsUpDownIcon className="opacity-50" /></Button></PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-[min(22rem,calc(100vw-2rem))] p-0">
        <Command shouldFilter={false} label={label}>
          <CommandInput value={typed} onValueChange={setTyped} placeholder={t('Search, or type a name')} />
          <CommandList className="max-h-72">
            {none && !name && <CommandGroup><CommandItem value="__usual" onSelect={() => choose('')} className="gap-2"><CheckIcon className={value ? 'opacity-0' : ''} />{none}</CommandItem></CommandGroup>}
            {found.some((m) => !isUnfiltered(m.id)) && <CommandGroup heading={found.some((m) => m.price) ? t('Price: dollars for a million tokens, read / written') : undefined}>{found.filter((m) => !isUnfiltered(m.id)).map(row)}</CommandGroup>}
            {found.some((m) => isUnfiltered(m.id)) && <CommandGroup heading={t('Without a safety filter')}>{found.filter((m) => isUnfiltered(m.id)).map(row)}</CommandGroup>}
            {name && !/\s/.test(name) && !found.some((m) => m.id === name) && <CommandGroup><CommandItem value="__typed" onSelect={() => choose(name)}>{t('Use “{name}”', { name })}</CommandItem></CommandGroup>}
            {!list && !name && <p className="px-3 py-4 text-sm text-muted-foreground">{t('Save a key and the models show up here.')}</p>}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** Says how the list is doing, and gets it again. */
export function ListState({ service }: { service: Service }) {
  const t = useT();
  const list = useModelList(service);
  if (!list) return null;
  const again = <Button variant="ghost" size="icon-xs" onClick={() => void loadModels(service, true)} aria-label={t('Get the models again')} title={t('Get the models again')}><RefreshCwIcon /></Button>;
  return (
    <div role="status" className="flex items-center gap-1.5 text-sm text-muted-foreground">
      {list.state === 'loading' ? <><Spinner /> {t('Getting the models')}</>
      : list.why ? <><span className="min-w-0 text-warn-text">{t(list.why)}</span>{again}</>
      : <>{t(list.models.length === 1 ? '1 model found' : '{n} models found', { n: list.models.length })}{again}</>}
    </div>
  );
}
