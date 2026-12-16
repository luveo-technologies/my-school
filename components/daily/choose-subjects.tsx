'use client';
/** Picks the subjects for the daily levels, with the grade and the exam they are for. */
import { useState } from 'react';
import { ArrowRightIcon, CheckIcon } from 'lucide-react';
import { cn } from 'cn';
import type { Standard } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useT } from '@/lib/i18n';
import { STANDARDS } from '@/lib/papers/format';
import { KINDS, kindOf } from '@/lib/quests/subjects';
import { useDaily } from '@/stores/daily';
import { SubjectIcon } from './subject-icon';

export interface Level { standard: Standard; grade: number; exam: string }
/** Which exam, and which grade when it is not a national one. */
export function LevelFields({ value, onChange }: { value: Level; onChange: (v: Level) => void }) {
  const t = useT();
  return (
    <div className="space-y-3">
      <ToggleGroup type="single" variant="outline" spacing={2} value={value.standard} onValueChange={(v) => v && onChange({ ...value, standard: v as Standard, grade: v === 'ol' ? Math.min(11, Math.max(10, value.grade)) : v === 'al' ? Math.max(12, value.grade) : value.grade > 11 ? 9 : value.grade })} aria-label={t('Which exam?')} className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
        {(Object.keys(STANDARDS) as Standard[]).map((k) => <ToggleGroupItem key={k} value={k} className="h-auto min-h-14 w-full flex-col items-start gap-0 rounded-xl px-3 py-2 text-start font-normal whitespace-normal data-[state=on]:border-brand data-[state=on]:bg-brand-soft"><span className="font-bold">{t(STANDARDS[k].name)}</span><span className="text-xs text-muted-foreground">{t(STANDARDS[k].note)}</span></ToggleGroupItem>)}
      </ToggleGroup>
      {(value.standard === 'term' || value.standard === 'other') && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5"><Label htmlFor="grade">{t('Grade')}</Label><Select value={String(value.grade)} onValueChange={(v) => onChange({ ...value, grade: +v })}><SelectTrigger id="grade" className="w-24"><SelectValue /></SelectTrigger><SelectContent>{[6, 7, 8, 9, 10, 11, 12, 13].map((g) => <SelectItem key={g} value={String(g)}>{g}</SelectItem>)}</SelectContent></Select></div>
          {value.standard === 'other' && <div className="min-w-48 flex-1 space-y-1.5"><Label htmlFor="exam">{t('Name of the exam')}</Label><Input id="exam" value={value.exam} maxLength={80} placeholder="Cambridge IGCSE" onChange={(e) => onChange({ ...value, exam: e.target.value })} /></div>}
        </div>
      )}
    </div>
  );
}
const GROUPS = [['main', 'Main subjects'], ['choice', 'Other subjects'], ['al', 'A/L subjects']] as const;

export function ChooseSubjects({ first, onDone }: { first?: boolean; onDone?: () => void }) {
  const t = useT();
  const have = useDaily((s) => s.subjects);
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [level, setLevel] = useState<Level>(() => ({ standard: have.at(-1)?.standard ?? 'term', grade: have.at(-1)?.grade ?? 9, exam: have.at(-1)?.exam ?? '' }));
  const [busy, setBusy] = useState(false);
  const taken = new Set(have.filter((s) => s.kind !== 'other').map((s) => s.kind));
  const ready = picked.length > 0 && (!picked.includes('other') || name.trim().length > 1);
  const save = async () => {
    setBusy(true);
    for (const kind of picked) await useDaily.getState().addSubject({ kind, name: kind === 'other' ? name.trim() : kindOf(kind).name, standard: level.standard, grade: level.grade, ...(level.standard === 'other' && level.exam.trim() ? { exam: level.exam.trim() } : {}) });
    await useDaily.getState().plan();
    setBusy(false);
    onDone?.();
  };
  return (
    <div className={cn('space-y-6', first && 'rounded-3xl border bg-card p-5 sm:p-7')}>
      {first && <div className="space-y-1"><h2 className="text-2xl font-bold tracking-tight">{t('Which subjects do you want to be good at?')}</h2><p className="text-muted-foreground">{t('You get one short level in each of them every day. After that you can add your school book.')}</p></div>}
      {GROUPS.map(([group, title]) => {
        const kinds = Object.entries(KINDS).filter(([id, k]) => k.group === group && !taken.has(id) && (group !== 'al' || level.standard === 'al'));
        return kinds.length > 0 && (
          <fieldset key={group} className="space-y-2">
            <legend className="mb-2 text-sm font-semibold text-muted-foreground">{t(title)}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {kinds.map(([id, k]) => { const on = picked.includes(id); return (
                <button key={id} type="button" aria-pressed={on} onClick={() => setPicked((p) => (on ? p.filter((x) => x !== id) : [...p, id]))} className={cn('flex min-h-14 items-center gap-3 rounded-2xl border-2 bg-background p-2 pe-3 text-start font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring', on ? 'border-brand bg-brand-soft' : 'hover:bg-accent')}>
                  <SubjectIcon kind={id} className="size-10 rounded-xl" /><span className="min-w-0 flex-1 text-[15px] leading-tight">{t(k.name)}</span>{on && <CheckIcon className="size-5 shrink-0 text-brand" strokeWidth={3} aria-hidden />}
                </button>
              ); })}
            </div>
          </fieldset>
        );
      })}
      {picked.includes('other') && <div className="max-w-sm space-y-1.5"><Label htmlFor="subject-name">{t('Name of the subject')}</Label><Input id="subject-name" autoFocus value={name} maxLength={50} onChange={(e) => setName(e.target.value)} /></div>}
      <div className="space-y-2"><p className="text-sm font-semibold text-muted-foreground">{t('What are you learning for?')}</p><LevelFields value={level} onChange={setLevel} /></div>
      <div className="flex items-center gap-4"><Button size="lg" disabled={!ready || busy} onClick={() => void save()}>{first ? t('Start my quests') : t('Add')} <ArrowRightIcon className="rtl:rotate-180" /></Button>{picked.length > 5 && <p className="text-sm text-muted-foreground">{t('That is {n} levels every day. You can begin with fewer.', { n: picked.length })}</p>}</div>
    </div>
  );
}
