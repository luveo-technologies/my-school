'use client';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useServer } from '@/lib/api';
import { useT } from '@/lib/i18n';

/** Shown when the server is protected by ACCESS_CODE. Skipping it keeps the built-in lessons working. */
export function AccessDialog() {
  const t = useT();
  const open = useServer((s) => s.askCode);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const close = () => useServer.setState({ askCode: false });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await fetch('/api/access', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) }).catch(() => null);
    if (!r?.ok) return setError(t('That code is not right.'));
    setError('');
    close();
    void useServer.getState().load();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <form onSubmit={(e) => void submit(e)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t('Class access code')}</DialogTitle>
            <DialogDescription>{t('Your teacher set a code for the AI on this site. Without it you can still use the built-in lessons and practice.')}</DialogDescription>
          </DialogHeader>
          <Input value={code} onChange={(e) => setCode(e.target.value)} aria-label={t('Access code')} aria-invalid={!!error} autoFocus autoComplete="off" />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={close}>{t('Use without AI')}</Button>
            <Button type="submit" disabled={!code.trim()}>{t('Continue')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
