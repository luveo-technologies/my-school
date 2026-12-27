'use client';
import { useState, type FormEvent } from 'react';
import { ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { webImage } from '@/lib/api';
import type { Picture } from '@/lib/content/drawings';
import { useT } from '@/lib/i18n';

/** Asks what to draw, or what to change in a picture that was drawn before. */
export function DrawDialog({ lesson, start, old, onClose, onDone }: { lesson: string; start: string; old?: Picture; onClose: () => void; onDone: (picture: Picture) => void }) {
  const t = useT();
  const [wish, setWish] = useState(old ? '' : start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const draw = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onDone(await webImage(`${lesson} ${old ? `${old.alt || start} ${wish.trim()}` : wish.trim()}`.trim()));
    } catch (x) {
      setError(x instanceof Error ? t(x.message) : t('The picture could not be made.'));
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{old ? t('Change the picture from the web') : t('Find a picture from the web')}</DialogTitle><DialogDescription>{old ? t('Describe what should be different. The source page stays attached to the new picture.') : t('Search the web for a relevant picture and add it with its source link.')}</DialogDescription></DialogHeader>
        <form onSubmit={(e) => void draw(e)} className="space-y-4">
          {old && <img src={old.src} alt={old.alt} className="mx-auto max-h-48 rounded-lg" />}
          <div className="space-y-2"><Label htmlFor="draw">{old ? t('What should be different?') : t('What should it show?')}</Label><Textarea id="draw" rows={3} maxLength={600} value={wish} onChange={(e) => setWish(e.target.value)} disabled={busy} /></div>
          {error && <p role="alert" className="text-sm text-warn-text">{error}</p>}
          <div className="flex justify-end"><Button type="submit" disabled={busy || wish.trim().length < 2 && !old}>{busy ? <Spinner /> : <ImageIcon />} {busy ? t('Searching') : t('Find the picture')}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
