'use client';
import { Volume2Icon } from 'lucide-react';
import type { Role } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useT } from '@/lib/i18n';
import { useEngine } from '@/lib/voice/kokoro';
import { kokoroOf, VOICES } from '@/lib/voice/voices';
import { speak, stopSpeaking, useVoices } from '@/lib/speech';
import { RoleAvatar } from './avatar';

const KIND = { teacher: 'Teacher', assistant: 'Helper', classmate: 'Classmate' } as const;
/** Names, characters and voices of everyone in the class. */
export function RosterEditor({ roles, onChange }: { roles: Role[]; onChange: (id: string, patch: Partial<Role>) => void }) {
  const t = useT();
  const voices = useVoices().filter((v) => /^(en|si|ta)/i.test(v.lang));
  const free = useEngine() === 'kokoro';
  return (
    <ul className="divide-y">
      {roles.map((r) => (
        <li key={r.id} className="grid grid-cols-[auto_1fr] gap-3 py-3.5 first:pt-0 last:pb-0">
          <RoleAvatar look={r.avatar} className="size-11" />
          <div className="grid min-w-0 gap-2 sm:grid-cols-2">
            <Input value={r.name} maxLength={30} onChange={(e) => onChange(r.id, { name: e.target.value })} aria-label={`${t(KIND[r.kind])}: ${t('Name')}`} />
            <div className="flex min-w-0 gap-1.5">
              {free ? <Select value={kokoroOf(r)} onValueChange={(kokoro) => onChange(r.id, { kokoro })}>
                <SelectTrigger className="min-w-0 flex-1" aria-label={`${r.name}: ${t('Voice')}`}><SelectValue /></SelectTrigger>
                <SelectContent>{VOICES.map((v) => <SelectItem key={v.id} value={v.id}>{v.name} · {t(v.accent)}, {t(v.kind)}</SelectItem>)}</SelectContent>
              </Select> : <Select value={r.voiceURI ?? 'auto'} onValueChange={(v) => onChange(r.id, { voiceURI: v === 'auto' ? undefined : v })}>
                <SelectTrigger className="min-w-0 flex-1" aria-label={`${r.name}: ${t('Voice')}`}><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="auto">{t('Automatic voice')}</SelectItem>{voices.map((v) => <SelectItem key={v.voiceURI} value={v.voiceURI}>{v.name}</SelectItem>)}</SelectContent>
              </Select>}
              <Button type="button" variant="outline" size="icon" aria-label={t('Hear {name}', { name: r.name })} onClick={() => { stopSpeaking(); void speak(`Hello, I am ${r.name}. ${r.trait}`, r); }}><Volume2Icon /></Button>
            </div>
            <Input value={r.trait} maxLength={160} onChange={(e) => onChange(r.id, { trait: e.target.value })} aria-label={`${r.name}: ${t('Character')}`} className="sm:col-span-2" />
          </div>
        </li>
      ))}
    </ul>
  );
}
