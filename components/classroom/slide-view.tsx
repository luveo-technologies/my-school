'use client';
import dynamic from 'next/dynamic';
import { useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import { isDrawn } from '@/lib/content/svg';
import { cn } from 'cn';
import type { Ground, ShapeName, SlideContent, SlideElement, SpotStyle, Tone } from '@/types';
import { Rich, termsIn, Tex } from '@/components/maths/math-text';
import { SaveFormula } from '@/components/maths/save-formula';
import { useSettings } from '@/stores/settings';
import { Glyph } from './icon';

const CodeBlock = dynamic(() => import('./code-block').then((m) => m.CodeBlock));
const Diagram = dynamic(() => import('./diagram').then((m) => m.Diagram));

export const WIDTH = 1000;
export const HEIGHT = 562.5;
/** One slide unit in a box whose width is the container. */
export const u = (n: number) => `${n / 10}cqw`;
export const TEXT: Record<Tone, string> = { ink: 'text-foreground', muted: 'text-muted-foreground', primary: 'text-brand', amber: 'text-warn-text', emerald: 'text-good-text', red: 'text-destructive', sky: 'text-sky-text', violet: 'text-violet-text', coral: 'text-coral-text' };
/** The strong form of a colour, for lines and solid parts. */
export const INK: Record<Tone, string> = { ink: 'var(--foreground)', muted: 'var(--muted-foreground)', primary: 'var(--brand)', amber: 'var(--color-warn)', emerald: 'var(--color-good)', red: 'var(--destructive)', sky: 'var(--sky-line)', violet: 'var(--violet-line)', coral: 'var(--coral-line)' };
/** What is readable on a part painted with INK. */
export const ON: Record<Tone, string> = { ink: 'var(--on-ink, var(--paper))', muted: 'var(--on-tone)', primary: 'var(--on-tone)', amber: '#10163c', emerald: '#10163c', red: 'var(--on-tone)', sky: 'var(--on-tone)', violet: 'var(--on-tone)', coral: 'var(--on-tone)' };
const soft = (tone: Tone) => `color-mix(in oklab, ${INK[tone]} 17%, var(--card))`;
/** `ground-cover` uses the colour of the lesson, set as `--tone`. */
export const groundClass = (g: Ground) => `ground ground-${g}`;

/** Makes text a little smaller when Sinhala meanings make it longer than its box. */
function Fit({ children, className, style, deps, look }: { children: ReactNode; className?: string; style?: CSSProperties; deps: string; look?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let alive = true;
    const run = () => {
      if (!alive) return;
      let size = 1;
      el.style.setProperty('--fit', '1');
      while (size > 0.5 && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)) {
        size = Math.max(0.5, size - 0.04);
        el.style.setProperty('--fit', size.toFixed(2));
      }
    };
    run();
    // A card can change when the window, font or language changes. Watch its
    // box as well as the initial render, rather than hiding the overflow once.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(run);
    observer?.observe(el);
    void document.fonts.ready.then(() => alive && run());
    return () => { alive = false; observer?.disconnect(); };
  }, [deps]);
  return <div ref={ref} data-look={look} className={cn('min-h-0 min-w-0', className)} style={style}>{children}</div>;
}

export function Chart({ element, className }: { element: Extract<SlideElement, { type: 'chart' }>; className?: string }) {
  const { data, chart, xLabel, yLabel } = element;
  const [w, h] = [600, 340];
  const box = { l: 52, r: 16, t: 24, b: xLabel ? 56 : 36 };
  const top = Math.max(...data.map((d) => d.value), 1);
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 5000, 10000].find((s) => top / s <= 6) ?? top / 5;
  const max = Math.ceil(top / step) * step;
  const Y = (v: number) => h - box.b - (v / max) * (h - box.t - box.b);
  const gap = (w - box.l - box.r) / data.length;
  const X = (i: number) => box.l + gap * (i + 0.5);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn('size-full', className)} role="img" aria-label={`${yLabel ?? ''} ${data.map((d) => `${d.name}: ${d.value}`).join(', ')}`} direction="ltr">
      {Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step).map((v) => (
        <g key={v}><line x1={box.l} x2={w - box.r} y1={Y(v)} y2={Y(v)} stroke="var(--border)" /><text x={box.l - 9} y={Y(v) + 5} textAnchor="end" fontSize="14" fill="var(--muted-foreground)">{v}</text></g>
      ))}
      {chart === 'bar' ? data.map((d, i) => <rect key={i} x={X(i) - gap * 0.32} y={Y(d.value)} width={gap * 0.64} height={h - box.b - Y(d.value)} rx="3" fill="var(--brand)" />) : (
        <><polyline points={data.map((d, i) => `${X(i)},${Y(d.value)}`).join(' ')} fill="none" stroke="var(--brand)" strokeWidth="3" />{data.map((d, i) => <circle key={i} cx={X(i)} cy={Y(d.value)} r="5" fill="var(--brand)" />)}</>
      )}
      {data.map((d, i) => <g key={i}><text x={X(i)} y={Y(d.value) - 8} textAnchor="middle" fontSize="14" fontWeight="600" fill="var(--foreground)">{d.value}</text><text x={X(i)} y={h - box.b + 20} textAnchor="middle" fontSize="14" fill="var(--foreground)">{d.name}</text></g>)}
      {xLabel && <text x={(box.l + w - box.r) / 2} y={h - 8} textAnchor="middle" fontSize="14" fill="var(--muted-foreground)">{xLabel}</text>}
      {yLabel && <text x="14" y={(h - box.b) / 2} textAnchor="middle" fontSize="14" fill="var(--muted-foreground)" transform={`rotate(-90 14 ${(h - box.b) / 2})`}>{yLabel}</text>}
    </svg>
  );
}

function Table({ rows, plain, style }: { rows: string[][]; plain?: boolean; style?: CSSProperties }) {
  return (
    <table className="w-full border-collapse overflow-hidden rounded-[.6em] bg-card text-start" style={style}>
      <thead><tr>{rows[0]?.map((c, i) => <th key={i} scope="col" className="border-b-2 border-brand/50 bg-muted px-[.7em] py-[.45em] text-start font-bold"><Rich text={c} plain={plain} /></th>)}</tr></thead>
      <tbody>{rows.slice(1).map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k} className={cn('border-b px-[.7em] py-[.45em] tabular-nums', k === 0 && 'font-semibold')}><Rich text={c} plain={plain} /></td>)}</tr>)}</tbody>
    </table>
  );
}
const Media = ({ element }: { element: Extract<SlideElement, { type: 'video' | 'audio' }> }) =>
  element.type === 'video' ? <video id={`media-${element.id}`} src={element.src} controls playsInline preload="metadata" title={element.title} className="size-full rounded-lg bg-black object-contain" /> : <audio id={`media-${element.id}`} src={element.src} controls preload="metadata" title={element.title} className="w-full" />;

const POINTS: Partial<Record<ShapeName, string>> = { triangle: '50,2 98,96 2,96', diamond: '50,2 98,50 50,98 2,50', hexagon: '26,5 74,5 98,50 74,95 26,95 2,50', star: '50,3 62,36 97,38 70,60 79,95 50,75 21,95 30,60 3,38 38,36' };
function Shape({ e }: { e: Extract<SlideElement, { type: 'shape' }> }) {
  const thin = Math.min(e.w, e.h) < 12;
  const fill = thin ? (e.tone === 'muted' ? 'var(--border)' : INK[e.tone]) : e.filled ? (Math.min(e.w, e.h) < 26 ? INK[e.tone] : soft(e.tone)) : undefined;
  const points = POINTS[e.shape];
  if (points || e.shape === 'blob') return (
    <svg className="size-full" viewBox="0 0 100 100" preserveAspectRatio="none" fill={fill ?? 'none'} stroke={e.filled ? 'none' : INK[e.tone]} strokeWidth="1.6" strokeLinejoin="round">
      {points ? <polygon points={points} vectorEffect="non-scaling-stroke" /> : <path d="M50 3C74 1 96 17 97 43c1 25-13 35-24 45C61 99 40 99 25 90 9 81 1 63 4 44 7 21 26 5 50 3Z" />}
    </svg>
  );
  const ring = e.shape === 'ring';
  return <div className={cn('size-full', e.shape === 'ellipse' || e.shape === 'pill' || ring ? 'rounded-full' : 'rounded-[1.6cqw]')} style={{ background: ring ? undefined : fill, border: ring ? `${u(Math.min(12, e.w / 12))} solid ${soft(e.tone)}` : e.filled || thin ? undefined : `${u(3)} solid ${INK[e.tone]}` }} />;
}
/** The path of a line inside its own box, straight or bent. */
export function linePath(e: Extract<SlideElement, { type: 'line' }>): string {
  const from = e.start ?? 'tl';
  const a = { x: from[1] === 'l' ? 0 : e.w, y: from[0] === 't' ? 0 : e.h };
  const b = { x: e.w - a.x, y: e.h - a.y };
  if (!e.bend) return `M${a.x} ${a.y}L${b.x} ${b.y}`;
  return `M${a.x} ${a.y}Q${(a.x + b.x) / 2 + (b.y - a.y) * e.bend} ${(a.y + b.y) / 2 - (b.x - a.x) * e.bend} ${b.x} ${b.y}`;
}
function Arrow({ e, live }: { e: Extract<SlideElement, { type: 'line' }>; live?: boolean }) {
  const tip = `tip-${e.id}`;
  const draw = live && !e.dash;
  return (
    <svg className="size-full overflow-visible" viewBox={`0 0 ${Math.max(1, e.w)} ${Math.max(1, e.h)}`} preserveAspectRatio="none">
      <defs><marker id={tip} viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="4.6" markerHeight="4.6" orient="auto-start-reverse"><path d="M1.5 1L8 5L1.5 9" fill="none" stroke={INK[e.tone]} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></marker></defs>
      <path d={linePath(e)} fill="none" stroke={INK[e.tone]} strokeWidth="4.5" strokeLinecap="round" pathLength={draw ? 1 : undefined} style={draw ? { strokeDasharray: 1, strokeDashoffset: 1, animation: 'ink .5s ease-out .5s forwards' } : e.dash ? { strokeDasharray: '2 12' } : undefined} markerEnd={e.arrow ? `url(#${tip})` : undefined} markerStart={e.both ? `url(#${tip})` : undefined} />
    </svg>
  );
}
type CardElement = Extract<SlideElement, { type: 'card' }>;
/** Empty cards are frames behind something else. */
export const isFrame = (e: SlideElement) => e.type === 'card' && !e.title && !e.text && !e.big && !e.icon;
/** `flow` is for phones: normal text sizes, and the box grows with its words. */
function Card({ e, live, skip, flow }: { e: CardElement; live?: boolean; skip?: ReadonlySet<string>; flow?: boolean }) {
  const locale = useSettings((s) => s.locale);
  const length = (e.title?.length ?? 0) + (e.text?.length ?? 0) + (e.big?.length ?? 0);
  const base = Math.max(16, Math.min(e.h > 230 && e.w > 300 ? 30 : 25, Math.sqrt(e.w * e.h) / 10.5, length > 240 ? 19 : length > 150 ? 21 : 30));
  const f = (n: number) => (flow ? `${n}px` : `calc(${u(base * n)} * var(--fit, 1))`);
  const gap = (n: number) => (flow ? `${n * 10}px` : u(n * 10));
  const small = e.h < 90;
  const row = flow || e.row;
  const alone = !e.text && !e.title;
  const plate = e.look === 'solid' ? { background: 'color-mix(in oklab, var(--on) 20%, transparent)', color: 'var(--on)' } : { background: 'var(--c)', color: 'var(--on)' };
  const side = flow ? '40px' : u(row ? Math.min(small ? 38 : 60, e.h * 0.55) : Math.min(66, e.h * 0.24));
  const body = (
    <>
      {e.icon && <span className="grid shrink-0 place-items-center rounded-[30%]" style={{ width: side, height: side, ...plate }}><Glyph name={e.icon} className="size-[58%]" /></span>}
      <div className={cn('min-h-0 min-w-0 break-words [overflow-wrap:anywhere]', row && 'flex-1', alone && 'text-center')}>
        {e.big && <p className={cn('font-extrabold tracking-tight', e.look !== 'solid' && TEXT[e.tone])} style={{ fontSize: flow ? '30px' : `calc(${u(alone ? Math.min(e.h * 0.44, 72) : base * 2)} * var(--fit, 1))`, lineHeight: 1.1 }}><Rich text={e.big} plain /></p>}
        {e.title && <p className="font-bold tracking-tight" style={{ fontSize: flow ? '17px' : f(1.1), lineHeight: 1.25 }}><Rich text={e.title} plain /></p>}
        {e.text && <p className={cn(e.title && 'opacity-90')} style={{ fontSize: flow ? '15.5px' : f(e.title ? 0.94 : 1.02), lineHeight: 1.4, marginTop: e.title ? '.22em' : 0 }}><Rich text={e.text} plain={!live} skip={skip} /></p>}
      </div>
    </>
  );
  const style = { '--c': INK[e.tone], '--on': ON[e.tone], padding: isFrame(e) ? 0 : flow ? '14px' : `${u(small ? 8 : 18)} ${u(row ? 18 : 22)}`, gap: gap(row ? 1.5 : 1.2) } as CSSProperties;
  const box = cn('slab flex', row ? 'items-center' : 'flex-col', !row && (alone ? 'items-center justify-center' : 'justify-center'));
  if (isFrame(e)) return <div data-look={e.look} className="slab size-full" style={style} />;
  return (
    <div className={cn('relative', !flow && 'size-full')}>
      {flow ? <div data-look={e.look} className={cn(box, 'rounded-xl!')} style={style}>{body}</div> : <Fit deps={`${e.title}|${e.text}|${e.big}|${e.w}|${e.h}|${locale}|${live}`} className={cn(box, 'size-full overflow-hidden')} style={style} look={e.look}>{body}</Fit>}
      {e.badge && <span className="absolute grid place-items-center rounded-full font-extrabold shadow-sm" style={{ background: INK[e.tone], color: ON[e.tone], ...(flow ? { width: 26, height: 26, fontSize: 13, top: -8, insetInlineStart: -8 } : { minWidth: u(38), height: u(38), padding: `0 ${u(8)}`, fontSize: u(20), top: u(-14), insetInlineStart: u(-12), outline: `${u(5)} solid color-mix(in oklab, var(--card) 60%, transparent)` }) }}>{e.badge}</span>}
    </div>
  );
}

/** What is inside one element. `live` turns on tap-a-word, players and saving. */
export function ElementBody({ e, live, skip, marked }: { e: SlideElement; live?: boolean; skip?: ReadonlySet<string>; marked?: boolean }) {
  const locale = useSettings((s) => s.locale);
  switch (e.type) {
    case 'text':
      return (
        <Fit deps={`${e.text}|${e.size}|${e.w}|${e.h}|${locale}|${live}`} className={cn('size-full overflow-hidden break-words [overflow-wrap:anywhere] leading-[1.38] whitespace-pre-line', TEXT[e.tone ?? 'ink'])} style={{ fontSize: `calc(${u(e.size)} * var(--fit, 1))`, fontWeight: e.weight ?? 400, textAlign: e.align }}>
          {marked ? <span className="spot-marker"><Rich text={e.text} plain={!live || e.id === 'title'} skip={skip} /></span> : <Rich text={e.text} plain={!live || e.id === 'title'} skip={skip} />}
        </Fit>
      );
    case 'formula':
      return (
        <div className={cn('relative grid size-full place-items-center', TEXT[e.tone ?? 'ink'])}>
          <Fit deps={`${e.tex}|${e.size}|${e.w}|${e.h}`} className="grid size-full place-items-center overflow-hidden" style={{ fontSize: `calc(${u(e.size)} * var(--fit, 1))` }}><Tex tex={`\\displaystyle ${e.tex}`} className="whitespace-nowrap" /></Fit>
          {live && e.formulaId && <SaveFormula id={e.formulaId} size="icon" className="absolute -end-4 -top-4 text-brand" />}
        </div>
      );
    case 'shape': return <Shape e={e} />;
    case 'line': return <Arrow e={e} live={live} />;
    case 'icon': {
      const plate = e.plate ?? 'none';
      return <div className={cn('grid size-full place-items-center', plate !== 'none' && 'rounded-[28%]')} style={{ color: plate === 'solid' ? ON[e.tone] : INK[e.tone], background: plate === 'solid' ? INK[e.tone] : plate === 'soft' ? soft(e.tone) : undefined }}><Glyph name={e.name} className={plate === 'none' ? 'size-full' : 'size-[58%]'} /></div>;
    }
    case 'card': return <Card e={e} live={live} skip={skip} />;
    case 'image':
      return <img src={e.src} alt={e.alt} className="size-full rounded-[0.8cqw] object-contain" loading="lazy" />;
    case 'table':
      return <Table rows={e.rows} plain={!live} style={{ fontSize: u(Math.min(24, (e.h / Math.max(1, e.rows.length)) * 0.46)) }} />;
    case 'chart':
      return <Chart element={e} />;
    case 'video':
    case 'audio':
      return live ? <Media element={e} /> : <div className="grid size-full place-items-center rounded-lg bg-muted text-muted-foreground" style={{ fontSize: u(22) }}>{e.title}</div>;
    case 'code':
      return live ? <div className="size-full rounded-lg border bg-card p-[1.4cqw]" style={{ fontSize: u(18) }}><CodeBlock code={e.code} lang={e.lang} className="size-full" /></div> : <pre className="size-full overflow-hidden rounded-lg border bg-card p-[1.4cqw] font-mono" style={{ fontSize: u(18) }}>{e.code}</pre>;
    case 'diagram':
      return <Diagram source={e.source} />;
  }
}
function skips(elements: SlideElement[]) {
  const before: string[] = [];
  const out = new Map<string, Set<string>>();
  for (const e of elements) {
    if (e.type !== 'text' && e.type !== 'card') continue;
    out.set(e.id, termsIn(before));
    if (e.id !== 'title' && e.text) before.push(e.text);
  }
  return out;
}

/** Which way of showing suits this element. */
const spotFor = (e: SlideElement, how?: SpotStyle): SpotStyle => how ?? (e.type === 'text' ? 'marker' : 'lift');
/** Lines the teacher draws around an element: a ring, a line below, or an arrow. */
function Drawn({ e, how }: { e: SlideElement; how: SpotStyle }) {
  if (how !== 'circle' && how !== 'underline' && how !== 'arrow') return null;
  const d = how === 'circle' ? `M${e.w * 0.62} -14C${e.w * 0.2} -30 -26 ${e.h * 0.1} -22 ${e.h * 0.55}C-18 ${e.h * 1.12} ${e.w * 0.4} ${e.h + 26} ${e.w * 0.72} ${e.h + 14}C${e.w + 34} ${e.h * 0.96} ${e.w + 32} ${e.h * 0.1} ${e.w * 0.48} -18`
    : how === 'underline' ? `M4 ${e.h + 7}C${e.w * 0.3} ${e.h - 3} ${e.w * 0.6} ${e.h + 15} ${e.w - 4} ${e.h + 4}`
    : e.x > 120 ? `M-96 ${e.h * 0.5 - 58}C-70 ${e.h * 0.5 - 6} -46 ${e.h * 0.5 + 4} -12 ${e.h * 0.5}` : `M${e.w + 78} ${e.h * 0.5 - 58}C${e.w + 60} ${e.h * 0.5 - 6} ${e.w + 40} ${e.h * 0.5 + 4} ${e.w + 12} ${e.h * 0.5}`;
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 z-10 size-full overflow-visible" viewBox={`0 0 ${Math.max(1, e.w)} ${Math.max(1, e.h)}`} preserveAspectRatio="none">
      <defs><marker id={`show-${e.id}`} viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M1.5 1L8 5L1.5 9" fill="none" stroke="var(--spot)" strokeWidth="2" strokeLinecap="round" /></marker></defs>
      <path d={d} fill="none" stroke="var(--spot)" strokeWidth="6" strokeLinecap="round" pathLength={1} markerEnd={how === 'arrow' ? `url(#show-${e.id})` : undefined} style={{ strokeDasharray: 1, strokeDashoffset: 1, animation: 'ink .6s ease-out forwards' }} />
    </svg>
  );
}

interface ViewProps { content: SlideContent; live?: boolean; spotlight?: string | null; how?: SpotStyle; laser?: string | null; onElement?: (id: string) => void; className?: string; children?: ReactNode; /** The first page of an older lesson gets the colour of the lesson, set as `--tone`. */ cover?: boolean }
const ground = (content: SlideContent, cover?: boolean) => groundClass(cover && content.background === 'paper' ? 'cover' : content.background);
/** The page at its true shape. Everything scales with the width of the box. */
export function SlideCanvas({ content, live, spotlight, how, laser, onElement, className, children, cover }: ViewProps) {
  const seen = useMemo(() => (live ? skips(content.elements) : null), [content.elements, live]);
  const dot = laser ? content.elements.find((e) => e.id === laser) : undefined;
  const some = spotlight && content.elements.some((e) => e.id === spotlight);
  return (
    <div className={cn('@container relative aspect-[1000/562.5] w-full overflow-hidden text-start', className)} dir="ltr">
      <div className={cn('absolute inset-0', ground(content, cover))}>
        {content.elements.map((e, i) => {
          const on = spotlight === e.id;
          const way = on ? spotFor(e, how) : undefined;
          const behind = e.type === 'shape' || e.type === 'line' || isFrame(e);
          return (
            <div
              key={e.id}
              onClick={onElement && (() => onElement(e.id))}
              className={cn('absolute transition-[transform,opacity] duration-300', some && !on && !behind && e.id !== 'title' && 'opacity-60', way === 'lift' && 'spot-lift spot-ring', on && way !== 'lift' && 'z-5')}
              style={{ left: u(e.x), top: u(e.y), width: u(e.type === 'line' ? Math.max(1, e.w) : e.w), height: u(e.type === 'line' ? Math.max(1, e.h) : e.h) }}
            >
              <div className="size-full" style={live ? { animation: `rise .5s cubic-bezier(.2,.8,.3,1) ${Math.min(i * 0.05, 0.8)}s backwards` } : undefined}><ElementBody e={e} live={live} skip={seen?.get(e.id)} marked={way === 'marker'} /></div>
              {way && live && <Drawn e={e} how={way} />}
            </div>
          );
        })}
      </div>
      {dot && <span aria-hidden className="pointer-events-none absolute z-10 size-3.5 rounded-full bg-red-500 shadow-[0_0_14px_5px_rgb(239_68_68/.55)]" style={{ left: `calc(${u(dot.x + Math.min(dot.w - 10, 26))})`, top: `calc(${u(dot.y + dot.h)} - 8px)`, animation: 'laser 1.1s ease-in-out infinite' }} />}
      {children}
    </div>
  );
}

/** The same page for phones: one column, normal text size, in reading order. */
export function SlideFlow({ content, spotlight, laser, className, cover }: ViewProps) {
  const root = useRef<HTMLDivElement>(null);
  const seen = useMemo(() => skips(content.elements), [content.elements]);
  const on = spotlight ?? laser;
  useLayoutEffect(() => {
    if (on) root.current?.querySelector(`[data-el="${CSS.escape(on)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [on]);
  // Pages with cards are written in reading order. Others are read from the top left.
  const list = content.elements.filter((e) => e.type !== 'shape' && e.type !== 'line' && e.type !== 'icon' && !isFrame(e) && e.id !== 'versus');
  if (!list.some((e) => e.type === 'card')) list.sort((a, b) => (Math.abs(a.y - b.y) < 40 ? a.x - b.x : a.y - b.y));
  return (
    <div ref={root} className={cn('@container', className)}><div className={cn('space-y-4 p-4', ground(content, cover))}>
      {list.map((e) => (
        <div key={e.id} data-el={e.id} className={cn('rounded-xl transition-opacity', on && on !== e.id && 'opacity-65', on === e.id && 'outline-3 outline-offset-3 outline-(--spot)')}>
          {e.type === 'text' ? <p className={cn('whitespace-pre-line', e.id === 'title' || e.size >= 34 ? 'text-2xl leading-snug font-bold tracking-tight' : e.id === 'credit' ? 'text-xs' : 'text-base leading-relaxed', e.size < 34 && (e.weight ?? 400) >= 600 && 'font-semibold', TEXT[e.tone ?? 'ink'])}><Rich text={e.text} plain={e.id === 'title'} skip={seen.get(e.id)} /></p>
          : e.type === 'card' ? <Card e={e} live flow skip={seen.get(e.id)} />
          : e.type === 'formula' ? (
            <div className={cn('space-y-2 rounded-lg border bg-card px-3 py-3.5', TEXT[e.tone ?? 'ink'])}><Tex tex={e.tex} block className="text-center text-lg" />{e.formulaId && <SaveFormula id={e.formulaId} className="mx-auto flex" />}</div>
          ) : e.type === 'table' ? <div className="overflow-x-auto scroll-thin"><Table rows={e.rows} style={{ fontSize: 15 }} /></div>
          : e.type === 'chart' ? <Chart element={e} />
          : e.type === 'audio' ? <Media element={e} />
          // A wide drawing keeps a size where its words can be read, and slides sideways.
          : <div className="overflow-x-auto scroll-thin"><div className={cn('@container w-full', e.type === 'image' && isDrawn(e.src) && e.w > e.h * 1.6 && 'min-w-[640px]')} style={{ aspectRatio: `${e.w}/${e.h}` }}><ElementBody e={e} live /></div></div>}
        </div>
      ))}
    </div></div>
  );
}
