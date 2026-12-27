'use client';
import { useState } from 'react';
import { BookIcon, SearchIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { Subject, TextbookChoice, TextbookLanguage } from '@/types';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useT } from '@/lib/i18n';
import { findBooks } from '@/lib/quests/textbooks';
import { useDaily } from '@/stores/daily';

const MEDIA: { value: TextbookLanguage; label: string }[] = [
  { value: 'en', label: 'English' }, { value: 'si', label: 'Sinhala' }, { value: 'ta', label: 'Tamil' },
];

/** A publisher catalog, not a library of arbitrary PDFs. The student chooses the medium. */
export function OfficialBook({ subject }: { subject: Subject }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<TextbookLanguage | ''>('');
  const [choices, setChoices] = useState<TextbookChoice[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState('');

  const find = async () => {
    if (!language) return;
    setBusy(true);
    setSearched(false);
    try {
      setChoices(await findBooks(subject, language));
      setSearched(true);
    } catch (error) { toast.error(error instanceof Error ? error.message : t('The textbook list could not be loaded.')); }
    finally { setBusy(false); }
  };
  const add = async (choice: TextbookChoice) => {
    setImporting(choice.id);
    try {
      const book = await useDaily.getState().importOfficialBook(subject.id, choice.id, choice.language);
      toast.success(t('{n} chapters found in “{name}”', { n: book.chapters.length, name: book.name }));
      setOpen(false);
    } catch (error) { toast.error(error instanceof Error ? error.message : t('The textbook could not be imported.')); }
    finally { setImporting(''); }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-dashed p-3">
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(!open)}><BookIcon /> {open ? t('Hide official textbooks') : t('Find an official textbook')}</Button>
      {open && <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{t('Find books for this subject and grade from the Sri Lankan education publisher. Choose the textbook language first.')}</p>
        <div className="space-y-1.5"><Label htmlFor={`medium-${subject.id}`}>{t('Textbook language')}</Label><Select value={language} onValueChange={(value) => { setLanguage(value as TextbookLanguage); setChoices([]); setSearched(false); }}><SelectTrigger id={`medium-${subject.id}`}><SelectValue placeholder={t('Choose a language')} /></SelectTrigger><SelectContent>{MEDIA.map((medium) => <SelectItem key={medium.value} value={medium.value}>{t(medium.label)}</SelectItem>)}</SelectContent></Select></div>
        <Button type="button" variant="secondary" size="sm" disabled={!language || busy} onClick={() => void find()}><SearchIcon /> {busy ? t('Finding books') : t('Find matching books')}</Button>
        {searched && !choices.length && <p className="text-sm text-muted-foreground">{t('No matching books were found. Try another language, or upload your own book.')}</p>}
        {choices.length > 0 && <ul className="space-y-2">{choices.map((choice) => <li key={choice.id} className="flex items-center gap-2 rounded-xl bg-muted p-2"><span className="bidi min-w-0 flex-1 text-sm font-medium">{choice.name}</span><Button type="button" size="sm" variant="outline" disabled={!!importing} onClick={() => void add(choice)}>{importing === choice.id ? t('Importing') : t('Import')}</Button></li>)}</ul>}
      </div>}
    </div>
  );
}
