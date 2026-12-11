'use client';
import { useEffect, useRef, useState } from 'react';
import { EraserIcon, PenLineIcon, Undo2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/lib/i18n';

type Stroke = { pts: [number, number][]; erase: boolean };

/** Finger or pen writing on squared paper. Calls back with a PNG after each stroke. */
export function SketchPad({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const drawing = useRef(false);
  const [erase, setErase] = useState(false);
  const [count, setCount] = useState(0);

  const paint = () => {
    const c = canvas.current!;
    const g = c.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#dfe5f2';
    g.lineWidth = 1;
    for (let i = 40; i < c.width; i += 40) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, c.height); g.stroke(); }
    for (let i = 40; i < c.height; i += 40) { g.beginPath(); g.moveTo(0, i); g.lineTo(c.width, i); g.stroke(); }
    g.lineCap = g.lineJoin = 'round';
    for (const s of strokes.current) {
      g.strokeStyle = s.erase ? '#ffffff' : '#1f1a2e';
      g.lineWidth = s.erase ? 38 : 5;
      g.beginPath();
      s.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (s.pts.length === 1) g.lineTo(s.pts[0][0] + 0.1, s.pts[0][1]);
      g.stroke();
    }
  };
  useEffect(paint, []);
  const at = (e: React.PointerEvent): [number, number] => {
    const box = canvas.current!.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * 1200, ((e.clientY - box.top) / box.height) * 760];
  };
  const done = () => {
    if (!drawing.current) return;
    drawing.current = false;
    setCount(strokes.current.length);
    onChange(strokes.current.length ? canvas.current!.toDataURL('image/png') : null);
  };
  const change = (next: Stroke[]) => {
    strokes.current = next;
    paint();
    setCount(next.length);
    onChange(next.length ? canvas.current!.toDataURL('image/png') : null);
  };
  return (
    <div className="space-y-2">
      <canvas
        ref={canvas} width={1200} height={760} aria-label={t('Drawing area')} className="aspect-[1200/760] w-full touch-none rounded-lg border bg-white"
        style={{ cursor: 'crosshair' }}
        onPointerDown={(e) => { drawing.current = true; e.currentTarget.setPointerCapture(e.pointerId); strokes.current.push({ pts: [at(e)], erase }); paint(); }}
        onPointerMove={(e) => { if (drawing.current) { strokes.current.at(-1)!.pts.push(at(e)); paint(); } }}
        onPointerUp={done} onPointerCancel={done}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant={erase ? 'outline' : 'secondary'} aria-pressed={!erase} onClick={() => setErase(false)}><PenLineIcon /> {t('Pen')}</Button>
        <Button type="button" size="sm" variant={erase ? 'secondary' : 'outline'} aria-pressed={erase} onClick={() => setErase(true)}><EraserIcon /> {t('Rubber')}</Button>
        <Button type="button" size="sm" variant="outline" disabled={!count} onClick={() => change(strokes.current.slice(0, -1))}><Undo2Icon /> {t('Undo')}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={!count} onClick={() => change([])}>{t('Clear')}</Button>
      </div>
    </div>
  );
}
