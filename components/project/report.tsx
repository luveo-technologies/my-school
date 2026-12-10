'use client';
import { useEffect, useRef, useState } from 'react';
import { DownloadIcon, ShareIcon } from 'lucide-react';
import type { Project } from '@/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { APP_NAME, TOPIC_NAMES } from '@/lib/config';
import { planOf } from '@/lib/content/projects';
import { download, slug } from '@/lib/files';
import { useT } from '@/lib/i18n';

const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
function reportText(p: Project): string {
  const t = planOf(p);
  const files = p.files.map((f) => `### ${f.name}\n\n\`\`\`${f.name.split('.').pop()}\n${f.content.trimEnd()}\n\`\`\``);
  return [`# ${p.title}`, `${TOPIC_NAMES[t.topic].en}. ${day(p.finishedAt ?? p.updatedAt)}. Made in ${APP_NAME}.`, p.brief, '## What I found out first', ...t.questions.map((q, i) => `**${q}**\n\n${p.discover[i]?.trim() || '(no answer)'}`), '## My plan', p.plan.map((x) => `- [${x.done ? 'x' : ' '}] ${x.text}`).join('\n'), '## Checks', p.checks.map((c) => `- ${p.passed.includes(c.id) ? 'Pass' : 'Not yet'}: ${c.label}`).join('\n'), '## Looking back', `**Something I am proud of**\n\n${p.reflection.proud.trim() || '(empty)'}`, `**The hardest part**\n\n${p.reflection.hard.trim() || '(empty)'}`, `**What I would add next**\n\n${p.reflection.next.trim() || '(empty)'}`, '## Code', ...files, ''].join('\n\n');
}
function paint(canvas: HTMLCanvasElement, p: Project) {
  const c = canvas.getContext('2d')!;
  const [w, h] = [1200, 630];
  canvas.width = w;
  canvas.height = h;
  const t = planOf(p);
  const sans = getComputedStyle(document.body).fontFamily;
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#e4efe8';
  c.lineWidth = 1;
  for (let x = 30; x < w; x += 30) { c.beginPath(); c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, h); c.stroke(); }
  for (let y = 30; y < h; y += 30) { c.beginPath(); c.moveTo(0, y + 0.5); c.lineTo(w, y + 0.5); c.stroke(); }
  c.fillStyle = '#15803d';
  c.fillRect(0, 0, 12, h);
  const wrap = (text: string, x: number, y: number, width: number, line: number, most: number) => {
    const words = text.split(/\s+/);
    let row = '';
    let n = 0;
    for (const word of words) {
      if (c.measureText(`${row} ${word}`).width > width && row) {
        n++;
        c.fillText(n === most ? `${row}…` : row, x, y);
        if (n === most) return y;
        y += line;
        row = word;
      } else row = row ? `${row} ${word}` : word;
    }
    c.fillText(row, x, y);
    return y;
  };
  c.font = `500 26px ${sans}`;
  c.fillText(TOPIC_NAMES[t.topic].en, 72, 104);
  c.fillStyle = '#17131f';
  c.font = `600 68px ${sans}`;
  let y = wrap(p.title, 70, 180, 1040, 76, 2);
  c.fillStyle = '#4b4657';
  c.font = `400 28px ${sans}`;
  y = wrap(p.reflection.proud.trim() || p.brief, 72, y + 62, 1040, 40, 3);
  p.checks.slice(0, 4).forEach((k, i) => {
    const ok = p.passed.includes(k.id);
    c.strokeStyle = c.fillStyle = ok ? '#15803d' : '#8b8698';
    c.lineWidth = 4;
    c.beginPath();
    const [x, top] = [74, y + 56 + i * 42];
    if (ok) { c.moveTo(x, top); c.lineTo(x + 8, top + 8); c.lineTo(x + 24, top - 12); } else { c.moveTo(x, top); c.lineTo(x + 22, top); }
    c.stroke();
    c.font = `400 25px ${sans}`;
    wrap(k.label, 114, top + 6, 1000, 0, 1);
  });
  c.fillStyle = '#6b6577';
  c.font = `500 22px ${sans}`;
  c.fillText(`${APP_NAME}  ·  ${day(p.finishedAt ?? p.updatedAt)}`, 72, 588);
}
export function Report({ project, open, setOpen }: { project: Project; open: boolean; setOpen: (v: boolean) => void }) {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    if (!open) return;
    setCanShare(!!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }));
    const id = requestAnimationFrame(() => { if (canvas.current) paint(canvas.current, project); });
    return () => cancelAnimationFrame(id);
  }, [open, project]);
  const name = slug(project.title);
  const blob = () => new Promise<Blob>((ok, bad) => canvas.current!.toBlob((b) => (b ? ok(b) : bad(new Error('No picture'))), 'image/png'));
  const share = async () => { try { await navigator.share({ title: project.title, files: [new File([await blob()], `${name}.png`, { type: 'image/png' })] }); } catch { /* The student closed the share sheet. */ } };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{t('Your project card')}</DialogTitle><DialogDescription>{t('The card has no name on it. The report has your answers, checks and code.')}</DialogDescription></DialogHeader>
        <canvas ref={canvas} role="img" aria-label={`${project.title}. ${t('{a} of {b} checks pass', { a: project.passed.length, b: project.checks.length })}`} className="w-full rounded-lg border" />
        <DialogFooter className="flex-wrap">
          <Button variant="outline" onClick={() => download(`${name}-report.md`, reportText(project), 'text/markdown')}><DownloadIcon /> {t('Save the report')}</Button>
          {canShare && <Button variant="outline" onClick={() => void share()}><ShareIcon /> {t('Share')}</Button>}
          <Button onClick={() => void blob().then((b) => download(`${name}.png`, b))} className="bg-[#15803d] text-white hover:bg-[#166534]"><DownloadIcon /> {t('Save the card')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
