'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/lib/i18n';
import { CODE, log } from '@/lib/research';
import { useSettings } from '@/stores/settings';
import { useUi } from '@/stores/ui';

export function ResearchDialog() {
  const t = useT();
  const open = useUi((s) => s.research);
  const { research, setResearch } = useSettings();
  const [code, setCode] = useState(research.code);
  const [agreed, setAgreed] = useState(false);
  const [share, setShare] = useState(research.shareText);
  const close = () => useUi.setState({ research: false });
  const valid = CODE.test(code);
  const start = () => {
    setResearch({ on: true, consentAt: Date.now(), code, shareText: share });
    log({ tool: 'research', action: 'start' });
    close();
  };
  const stop = () => {
    log({ tool: 'research', action: 'stop' });
    setResearch({ on: false });
    close();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Research Mode')}</DialogTitle>
          <DialogDescription>{research.on ? t('Recording for {code}. You can stop at any time.', { code: research.code }) : t('This helps us find out which kind of help works. You can say no, and everything still works.')}</DialogDescription>
        </DialogHeader>
        {research.on ? (
          <DialogFooter>
            <Button variant="outline" asChild><Link href="/settings#research" onClick={close}>{t('Data and export')}</Link></Button>
            <Button variant="destructive" onClick={stop}>{t('Stop recording')}</Button>
          </DialogFooter>
        ) : (
          <>
            <ul className="list-disc space-y-1.5 ps-5 text-sm">
              <li>{t('It records which tool you use, hints, tries, time, and the kind of mistake.')}</li>
              <li>{t('It does not ask for your name, email or school.')}</li>
              <li>{t('It stays on this device until someone exports it.')}</li>
              <li>{t('You can delete it with your code whenever you want.')}</li>
            </ul>
            <div className="space-y-2">
              <Label htmlFor="student-code">{t('Your student code')}</Label>
              <Input id="student-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().trim())} maxLength={3} className="w-28 font-mono" aria-invalid={code.length === 3 && !valid} aria-describedby="code-help" />
              <p id="code-help" className="text-sm text-muted-foreground">{t('From S01 to S99. Your teacher gives you one.')}</p>
            </div>
            <Label className="items-start gap-3 font-normal"><Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" /> {t('I understand, and I agree to take part.')}</Label>
            <Label className="items-start gap-3 font-normal"><Checkbox checked={share} onCheckedChange={(v) => setShare(v === true)} className="mt-0.5" /> {t('Also keep the questions I type. This is optional.')}</Label>
            <DialogFooter>
              <Button variant="ghost" onClick={close}>{t('No, thanks')}</Button>
              <Button onClick={start} disabled={!agreed || !valid}>{t('Start')}</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
