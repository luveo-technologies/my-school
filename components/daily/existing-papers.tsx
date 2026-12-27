'use client';
import { useEffect, useId, useState } from 'react';
import { ExternalLinkIcon, PlusIcon, SearchIcon, Trash2Icon } from 'lucide-react';
import type { ExistingPaper, Standard, TextbookLanguage } from '@/types';
import { addExistingPaper, officialPapers } from '@/lib/api';
import { existingPaperDetails, MAX_EXISTING_PAPERS } from '@/lib/papers/existing';
import { useT } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface Props {
  standard: Standard;
  grade: number;
  subject: string;
  subjectName: string;
  term: string;
  year: string;
  value: ExistingPaper[];
  onChange: (papers: ExistingPaper[]) => void;
}
const LANGUAGE_NAME: Record<TextbookLanguage, string> = { en: 'English', si: 'Sinhala', ta: 'Tamil' };

export function ExistingPapers({ standard, grade, subject, subjectName, term, year, value, onChange }: Props) {
  const t = useT();
  const id = useId();
  const [tab, setTab] = useState<'catalog' | 'link'>('catalog');
  const [results, setResults] = useState<ExistingPaper[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [publisher, setPublisher] = useState('');
  const [language, setLanguage] = useState<TextbookLanguage | ''>('');
  const yearNumber = year.trim() ? Number(year) : undefined;
  const validYear = yearNumber === undefined || Number.isInteger(yearNumber) && yearNumber >= 1000 && yearNumber <= 9999;
  const update = (papers: ExistingPaper[]) => {
    if (papers.length > MAX_EXISTING_PAPERS) { setError(t('You can add up to {n} links to one request.', { n: MAX_EXISTING_PAPERS })); return false; }
    setError(''); onChange(papers); return true;
  };

  useEffect(() => { setResults([]); setSearched(false); setError(''); }, [subject, subjectName, standard, grade, term, year]);

  const find = async () => {
    if (!validYear) { setError(t('Enter a four-digit year, or leave it blank.')); return; }
    setBusy(true); setError(''); setSearched(false);
    try {
      setResults(await officialPapers({ subject, subjectName, standard, grade, term: term.trim() || undefined, year: yearNumber }));
      setSearched(true);
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('The official paper catalog could not be loaded.')); }
    finally { setBusy(false); }
  };
  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validYear) { setError(t('Enter a four-digit year, or leave it blank.')); return; }
    setBusy(true); setError('');
    try {
      const paper = await addExistingPaper({ title: title.trim(), url: url.trim(), publisher: publisher.trim(), grade, subject: subjectName, standard, language: language || undefined, term: term.trim() || undefined, year: yearNumber });
      if (update([...value, paper])) { setTitle(''); setUrl(''); }
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('That link could not be added.')); }
    finally { setBusy(false); }
  };
  const addCatalog = (paper: ExistingPaper) => { if (!value.some((old) => old.url === paper.url)) update([...value, paper]); };

  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 font-bold">{t('Official and past papers')}</legend>
      <p className="text-sm text-muted-foreground">{t('Optional. These links stay separate from your generated practice paper and its attempt history.')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant={tab === 'catalog' ? 'default' : 'outline'} onClick={() => setTab('catalog')}><SearchIcon /> {t('Official catalog')}</Button>
        <Button type="button" size="sm" variant={tab === 'link' ? 'default' : 'outline'} onClick={() => setTab('link')}><PlusIcon /> {t('Add a link')}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-warn-text">{error}</p>}
      {tab === 'catalog' ? <div className="space-y-3 rounded-2xl border p-3">
        <p className="text-sm text-muted-foreground">{t('Search the Department of Examinations catalog. Results keep their actual exam title and metadata; they are not relabeled as school term tests.')}</p>
        <Button type="button" size="sm" variant="secondary" disabled={busy || !validYear} onClick={() => void find()}><SearchIcon /> {busy ? t('Searching') : t('Find official papers')}</Button>
        {!validYear && <p className="text-sm text-warn-text">{t('Enter a four-digit year, or leave it blank.')}</p>}
        {searched && !results.length && <p className="text-sm text-muted-foreground">{t('No matching papers were found in the latest official catalog entries. You can add a link instead.')}</p>}
        {results.length > 0 && <ul className="max-h-64 space-y-2 overflow-y-auto scroll-thin">{results.map((paper) => {
          const added = value.some((old) => old.url === paper.url);
          return <li key={paper.id} className="rounded-xl bg-muted p-3"><div className="flex items-start gap-2"><div className="min-w-0 flex-1"><p className="bidi text-sm font-semibold">{paper.title}</p><p className="mt-1 text-xs text-muted-foreground">{existingPaperDetails(paper)}</p></div><Button type="button" size="sm" variant="outline" disabled={added} onClick={() => addCatalog(paper)}>{added ? t('Added') : t('Add')}</Button></div></li>;
        })}</ul>}
      </div> : <form onSubmit={(event) => void add(event)} className="space-y-3 rounded-2xl border p-3">
        <div className="space-y-1.5"><Label htmlFor={`${id}-title`}>{t('Paper title')}</Label><Input id={`${id}-title`} required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor={`${id}-url`}>{t('Public HTTPS link')}</Label><Input id={`${id}-url`} required type="url" dir="ltr" maxLength={2000} value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://…" /></div>
        <div className="space-y-1.5"><Label htmlFor={`${id}-publisher`}>{t('School, department or publisher')}</Label><Input id={`${id}-publisher`} required maxLength={160} value={publisher} onChange={(event) => setPublisher(event.target.value)} /><p className="text-xs text-muted-foreground">{t('This records who supplied the link; it does not by itself prove official status.')}</p></div>
        <div className="space-y-1.5"><Label htmlFor={`${id}-language`}>{t('Paper language (optional)')}</Label><Select value={language || 'any'} onValueChange={(value) => setLanguage(value === 'any' ? '' : value as TextbookLanguage)}><SelectTrigger id={`${id}-language`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="any">{t('Not specified')}</SelectItem>{(['en', 'si', 'ta'] as const).map((item) => <SelectItem key={item} value={item}>{t(LANGUAGE_NAME[item])}</SelectItem>)}</SelectContent></Select></div>
        <Button type="submit" size="sm" disabled={busy || !title.trim() || !url.trim() || !publisher.trim() || !validYear}><PlusIcon /> {busy ? t('Adding') : t('Add this link')}</Button>
      </form>}
      {value.length > 0 && <div className="space-y-2"><h3 className="text-sm font-bold">{t('Links for this request')}</h3><ul className="space-y-2">{value.map((paper) => <li key={paper.id} className="flex items-start gap-2 rounded-xl bg-muted p-3"><a href={paper.url} target="_blank" rel="noreferrer" className="bidi min-w-0 flex-1 text-sm font-medium text-brand underline underline-offset-4">{paper.title} <ExternalLinkIcon className="inline size-3.5" /></a><Button type="button" variant="ghost" size="icon-sm" aria-label={t('Remove {name}', { name: paper.title })} onClick={() => update(value.filter((old) => old.id !== paper.id))}><Trash2Icon /></Button></li>)}</ul></div>}
    </fieldset>
  );
}
