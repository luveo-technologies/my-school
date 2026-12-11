'use client';
import { useState } from 'react';
import { LanguagesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { chat, useHasAi } from '@/lib/api';
import { isSinhala } from '@/lib/speech';
import { Rich } from './math-text';

/** "Explain in Sinhala". Uses the written Sinhala when there is one, and the AI model when there is not. */
export function ExplainSinhala({ si, text, size = 'sm' }: { si?: string; text: string; size?: 'sm' | 'xs' }) {
  const hasAi = useHasAi();
  const [open, setOpen] = useState(false);
  const [made, setMade] = useState('');
  const [busy, setBusy] = useState(false);
  if (!si && !hasAi) return null;
  const show = async () => {
    setOpen(!open);
    if (si || made || open) return;
    setBusy(true);
    let out = '';
    try {
      await chat({ mode: 'study', text: `Explain this to me in simple Sinhala, keeping subject words in English:\n${text}`, topic: 'other', title: '', points: [], turn: 0, history: [] }, { turn: () => {}, text: (p) => { out += p; } });
      setMade(isSinhala(out) ? out : 'දැන් සිංහල පැහැදිලි කිරීමක් ගන්න බැහැ. පස්සේ ආයෙත් උත්සාහ කරන්න.');
    } catch {
      setMade('දැන් සිංහල පැහැදිලි කිරීමක් ගන්න බැහැ. පස්සේ ආයෙත් උත්සාහ කරන්න.');
    }
    setBusy(false);
  };
  return (
    <div className="space-y-2">
      <Button type="button" variant="ghost" size={size} className="-ms-2 text-brand" onClick={() => void show()} aria-expanded={open} disabled={busy}>
        <LanguagesIcon /> <span lang="si">{open ? 'සිංහල වහන්න' : 'සිංහලෙන් පැහැදිලි කරන්න'}</span>
      </Button>
      {open && (si || made) && <div lang="si" className="border-s-2 border-brand/40 ps-3.5 text-[15px] animate-in fade-in">{(si ?? made).split('\n').map((l, i) => <p key={i}><Rich text={l} plain /></p>)}</div>}
    </div>
  );
}
