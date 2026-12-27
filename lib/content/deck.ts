/**
 * Lays out a slide from its parts. The AI and the built-in lessons say WHAT is on a page and which arrangement fits;
 * the places, sizes and arrows are worked out here, so that nothing overlaps. A slide is 1000 by 562.5 units.
 */
import type { CardLook, Course, Ground, SlideContent, SlideElement, Tone } from '@/types';
import { iconFor, iconNamed } from './icons';

export const LAYOUTS = ['hero', 'cards', 'steps', 'cycle', 'compare', 'timeline', 'split', 'focus'] as const;
export type Layout = (typeof LAYOUTS)[number];
export const GROUNDS: Ground[] = ['paper', 'violet', 'grid', 'dots', 'cover', 'night', 'ocean', 'forest', 'plum', 'dusk', 'sand', 'sky', 'mint', 'rose'];
export const TONES: Tone[] = ['ink', 'muted', 'primary', 'amber', 'emerald', 'red', 'sky', 'violet', 'coral'];

export type Part = { id?: string } & (
  | { kind: 'card'; title?: string; text?: string; icon?: string; big?: string; badge?: string; tone?: Tone; look?: CardLook }
  | { kind: 'picture'; src: string; alt: string }
  | { kind: 'formula'; tex: string; label?: string; formulaId?: string; size?: number }
  | { kind: 'table'; rows: string[][] }
  | { kind: 'chart'; chart: 'bar' | 'line'; data: { name: string; value: number }[]; xLabel?: string; yLabel?: string }
  | { kind: 'diagram'; source: string }
  /** One line at the bottom of the page. */
  | { kind: 'note'; text: string; icon?: string; tone?: Tone }
);
export interface Spec { title: string; lead?: string; layout?: Layout; ground?: Ground; parts: Part[]; /** Free elements drawn on top. */ extras?: SlideElement[]; credit?: string }
type Card = Extract<Part, { kind: 'card' }>;
type Visual = Exclude<Part, { kind: 'card' } | { kind: 'note' }>;
interface Box { x: number; y: number; w: number; h: number }
type Pt = { x: number; y: number };

const COLOURS: Tone[] = ['primary', 'amber', 'emerald', 'coral', 'sky', 'violet'];
/** A lesson goes through these, so that no two pages after each other look the same. */
const WALK: Ground[] = ['cover', 'paper', 'sand', 'night', 'dots', 'mint', 'plum', 'sky', 'paper', 'ocean', 'rose', 'grid', 'forest', 'violet', 'dusk'];
export const groundFor = (page: number): Ground => WALK[page % WALK.length];
const LEFT = 56, WIDE = 888;

/** Keep a displayed heading or card sentence readable without changing the saved lesson text. */
export function shortText(text: string, max: number): string {
  // Never cut a formula or a LaTeX command in half. The slide fitter can scale it.
  if (text.length <= max || /[$\\]/.test(text)) return text;
  const cut = text.slice(0, Math.max(1, max - 1));
  const at = cut.lastIndexOf(' ');
  return `${cut.slice(0, at > max * 0.55 ? at : cut.length).trim()}…`;
}

/** An arrow from one point to another. */
export function arrow(id: string, a: Pt, b: Pt, tone: Tone = 'muted', bend = 0, more: { dash?: boolean; arrow?: boolean } = {}): SlideElement {
  return { id, type: 'line', x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y), start: `${b.y >= a.y ? 't' : 'b'}${b.x >= a.x ? 'l' : 'r'}` as 'tl', tone, arrow: true, ...(bend ? { bend } : {}), ...more };
}
/** The point where the line from the middle of a box to `to` leaves the box, with a little air. */
function edge(box: Box, to: Pt, air = 8): Pt {
  const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const dx = to.x - c.x, dy = to.y - c.y;
  const k = Math.min((box.w / 2 + air) / (Math.abs(dx) || 1e-6), (box.h / 2 + air) / (Math.abs(dy) || 1e-6), 1);
  return { x: c.x + dx * k, y: c.y + dy * k };
}
const mid = (b: Box): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

export function layOut(spec: Spec): SlideContent {
  // A long web heading is not a slide heading. Keep the full title in the scene, but
  // give the drawn page a short, two-line-safe title.
  spec = { ...spec, title: shortText(spec.title.trim() || 'Untitled page', 64) };
  const parts = spec.parts.map((p, i) => ({ ...p, id: p.id ?? `p${i}` })) as (Part & { id: string })[];
  const used = new Set<string>();
  const cards = parts.filter((p): p is Card & { id: string } => p.kind === 'card').slice(0, 6).map((c, i): Card & { id: string } => {
    const icon = iconNamed(c.icon) ?? (c.big ? undefined : iconFor(`${c.title ?? ''} ${c.text ?? ''}`, used));
    if (icon) used.add(icon);
    return { ...c, icon, tone: c.tone ?? COLOURS[i % COLOURS.length] };
  });
  const visual = parts.find((p): p is Visual & { id: string } => p.kind !== 'card' && p.kind !== 'note');
  const second = parts.find((p): p is Visual & { id: string } => p.kind !== 'card' && p.kind !== 'note' && p !== visual);
  const note = parts.find((p): p is Extract<Part, { kind: 'note' }> & { id: string } => p.kind === 'note');
  const out: SlideElement[] = [];
  const put = (c: Card & { id: string }, box: Box, more: { look?: CardLook; badge?: string; row?: boolean } = {}) =>
    out.push({ id: c.id, type: 'card', ...round(box), tone: c.tone!, look: c.look ?? more.look ?? 'soft', row: more.row ?? box.w / box.h > 2.1, ...(c.title ? { title: c.title } : {}), ...(c.text ? { text: c.text } : {}), ...(c.icon ? { icon: c.icon } : {}), ...(c.big ? { big: c.big } : {}), ...(c.badge ?? more.badge ? { badge: c.badge ?? more.badge } : {}) });
  const show = (v: Visual & { id: string }, box: Box) => {
    const at = { id: v.id, ...round(box) };
    if (v.kind === 'picture') out.push({ ...at, type: 'image', src: v.src, alt: v.alt });
    if (v.kind === 'formula') {
      out.push({ id: `${v.id}-box`, type: 'card', ...round(box), tone: 'primary', look: 'line' });
      const text = v.label ? 34 : 0;
      out.push({ ...at, x: at.x + 16, w: at.w - 32, y: at.y + 10, h: at.h - 20 - text, type: 'formula', tex: v.tex, size: v.size ?? sizeOf(v.tex, at.w - 48, Math.min(56, at.h * 0.42)), ...(v.label ? { label: v.label } : {}), ...(v.formulaId ? { formulaId: v.formulaId } : {}) });
      if (v.label) out.push({ id: `${v.id}-name`, type: 'text', x: at.x + 16, y: at.y + at.h - 42, w: at.w - 32, h: 30, text: v.label, size: 19, align: 'center', tone: 'primary', weight: 600 });
    }
    if (v.kind === 'table') out.push({ ...at, type: 'table', rows: v.rows });
    if (v.kind === 'chart') out.push({ ...at, type: 'chart', chart: v.chart, data: v.data, ...(v.xLabel ? { xLabel: v.xLabel } : {}), ...(v.yLabel ? { yLabel: v.yLabel } : {}) });
    if (v.kind === 'diagram') out.push({ ...at, type: 'diagram', source: v.source });
  };

  const layout = choose(spec.layout, cards.length, visual);
  const bottom = (note ? 452 : 528) - (spec.credit ? 14 : 0);
  if (layout === 'hero') {
    const big = !cards.length;
    const low = big ? bottom : bottom - 142;
    const art: Box = big ? { x: 560, y: 60, w: 384, h: low - 70 } : { x: 612, y: 34, w: 332, h: low - 50 };
    out.push({ id: 'title', type: 'text', x: LEFT, y: big ? 120 : 52, w: art.x - LEFT - 36, h: 136, text: spec.title, size: spec.title.length > 30 ? 46 : 56, weight: 700 });
    if (spec.lead) out.push({ id: 'lead', type: 'text', x: LEFT, y: big ? 272 : 200, w: art.x - LEFT - 40, h: low - (big ? 280 : 208), text: spec.lead, size: 25 });
    if (visual) show(visual, art);
    else scene(out, art, [...cards.map((c) => c.icon), iconFor(`${spec.title} ${spec.lead ?? ''}`)].filter((i): i is string => !!i));
    grid(cards.slice(0, 4), { x: LEFT, y: low, w: WIDE, h: bottom - low }, 1).forEach(([c, box]) => put(c, box, { row: cards.length < 4 }));
  } else {
    const long = spec.title.length;
    out.push({ id: 'title', type: 'text', x: LEFT, y: 32, w: WIDE, h: 60, text: spec.title, size: long > 52 ? 29 : long > 36 ? 34 : 40, weight: 700 });
    if (spec.lead) out.push({ id: 'lead', type: 'text', x: LEFT, y: 92, w: WIDE, h: spec.lead.length > 84 ? 62 : 36, text: spec.lead, size: 22, tone: 'muted' });
    const top = spec.lead ? (spec.lead.length > 84 ? 166 : 142) : 112;
    const body: Box = { x: LEFT, y: top, w: WIDE, h: bottom - top };
    if (layout === 'split' && visual) {
      const wide = visual.kind === 'diagram' || (visual.kind === 'table' && (visual.rows[0]?.length ?? 0) > 3);
      if (!cards.length) {
        if (second) { show(visual, { ...body, w: 434 }); show(second, { ...body, x: LEFT + 454, w: 434 }); } else show(visual, body);
      } else if (wide) {
        const h = Math.round(body.h * 0.56);
        show(visual, { ...body, h });
        grid(cards.slice(0, 4), { ...body, y: body.y + h + 18, h: body.h - h - 18 }, 1).forEach(([c, box]) => put(c, box));
      } else {
        const list = cards.slice(0, 4);
        const w = visual.kind === 'picture' ? Math.min(420, body.h) : 432;
        const left = spec.title.length % 2 === 1;
        if (second) { const h = (body.h - 16) / 2; show(visual, { x: left ? LEFT : 944 - w, y: body.y, w, h }); show(second, { x: left ? LEFT : 944 - w, y: body.y + h + 16, w, h }); }
        else show(visual, { x: left ? LEFT : 944 - w, y: body.y, w, h: body.h });
        const h = Math.min(170, (body.h - 14 * (list.length - 1)) / list.length);
        const y = body.y + (body.h - h * list.length - 14 * (list.length - 1)) / 2;
        list.forEach((c, i) => put(c, { x: left ? LEFT + w + 26 : LEFT, y: y + i * (h + 14), w: WIDE - w - 26, h }, { row: true }));
      }
    } else if (layout === 'focus' && visual) {
      const h = Math.min(170, body.h * 0.44);
      const w = Math.min(WIDE, 620);
      const box = { x: 500 - w / 2, y: body.y, w, h };
      show(visual, box);
      const low: Box = { ...body, y: body.y + h + 52, h: body.h - h - 52 };
      grid(cards.slice(0, 4), low, 1).forEach(([c, b], i, all) => {
        put(c, b, { row: false });
        const from = { x: box.x + (box.w * (i + 1)) / (all.length + 1), y: box.y + box.h + 6 };
        const to = { x: b.x + b.w / 2, y: b.y - 6 };
        out.push(arrow(`${c.id}-arrow`, from, to, c.tone, Math.abs(to.x - from.x) < 30 ? 0 : to.x > from.x ? 0.18 : -0.18));
      });
    } else if (layout === 'steps') steps(cards, body, put, out);
    else if (layout === 'cycle') cycle(cards, body, put, out, visual, show, iconFor(spec.title));
    else if (layout === 'timeline') timeline(cards, body, put, out);
    else if (layout === 'compare') {
      const w = (WIDE - 56) / 2;
      cards.slice(0, 2).forEach((c, i) => put(c, { ...body, x: LEFT + i * (w + 56), w }, { row: false, look: 'soft' }));
      out.push({ id: 'versus', type: 'card', x: 473, y: body.y + body.h / 2 - 27, w: 54, h: 54, tone: 'ink', look: 'solid', big: /^(?:cross|warning)$/.test(cards[0].icon ?? '') ? '→' : 'vs' });
    } else grid(cards, body).forEach(([c, box], i) => put(c, box, { look: cards.length < 3 && i === 0 ? 'solid' : 'soft' }));
  }
  if (note) out.push({ id: note.id, type: 'card', x: LEFT, y: bottom + 16, w: WIDE, h: 60, tone: note.tone ?? 'amber', look: 'line', row: true, icon: iconNamed(note.icon) ?? 'bulb', text: note.text });
  if (spec.credit) out.push({ id: 'credit', type: 'text', x: LEFT, y: 534, w: WIDE, h: 22, text: spec.credit, size: 13, tone: 'muted' });
  const elements = [...out, ...(spec.extras ?? [])].map((e): SlideElement => {
    // A bad arrangement must never create a negative or off-page box. Keep the
    // calculated layout where possible, and only clamp elements that need it.
    const w = Math.max(e.type === 'line' ? 0 : 1, Math.min(1000, e.w || 1));
    const h = Math.max(e.type === 'line' ? 0 : 1, Math.min(563, e.h || 1));
    return { ...e, w, h, x: Math.max(0, Math.min(1000 - w, e.x || 0)), y: Math.max(0, Math.min(563 - h, e.y || 0)) };
  });
  return { type: 'slide', background: spec.ground ?? 'paper', elements };
}
const round = (b: Box): Box => ({ x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) });
/** Long formulas get a smaller size, so that they stay inside their box. */
export function sizeOf(tex: string, w: number, max: number): number {
  const seen = tex.replace(/\\text\{([^}]*)\}/g, '$1').replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a: string, b: string) => (a.length > b.length ? a : b)).replace(/\\x?(?:right|left)arrow(?:\{([^{}]*)\})?/g, '->$1').replace(/\\[a-zA-Z]+|[{}\\&_^]/g, ' ').replace(/\s+/g, ' ').length;
  return Math.max(16, Math.min(max, Math.floor(w / Math.max(4, seen * 0.62))));
}
/** The wish is kept when it works for this page. */
function choose(wish: Layout | undefined, cards: number, visual?: Visual): Layout {
  if (wish === 'hero') return 'hero';
  if (visual?.kind === 'formula' && cards && (wish === 'focus' || !wish)) return 'focus';
  if (wish === 'cycle' && cards >= 3 && (!visual || visual.kind === 'picture')) return 'cycle';
  if (visual) return wish === 'focus' && cards && cards < 5 ? 'focus' : 'split';
  if ((wish === 'steps' && cards >= 2) || (wish === 'timeline' && cards >= 3) || (wish === 'compare' && cards === 2)) return wish;
  return 'cards';
}
/** Cards in even rows. The last row stands in the middle. */
function grid<C>(cards: C[], box: Box, rows?: number): [C, Box][] {
  const n = cards.length;
  if (!n) return [];
  const across = rows === 1 ? n : n < 4 ? n : n === 4 ? (box.h > 260 ? 2 : 4) : 3;
  const down = Math.ceil(n / across);
  const gap = 20;
  const w = (box.w - gap * (across - 1)) / across;
  const h = Math.min(rows === 1 ? 999 : 320, (box.h - gap * (down - 1)) / down);
  const y0 = box.y + (box.h - h * down - gap * (down - 1)) / 2;
  return cards.map((c, i) => {
    const r = Math.floor(i / across);
    const inRow = r === down - 1 ? n - r * across : across;
    const x0 = box.x + (box.w - inRow * w - (inRow - 1) * gap) / 2;
    return [c, { x: x0 + (i % across) * (w + gap), y: y0 + r * (h + gap), w, h }];
  });
}
type Put = (c: Card & { id: string }, box: Box, more?: { look?: CardLook; badge?: string; row?: boolean }) => void;
function steps(cards: (Card & { id: string })[], body: Box, put: Put, out: SlideElement[]) {
  const n = cards.length;
  const across = n <= 4 ? n : 3;
  const gap = 46;
  const w = (body.w - gap * (across - 1)) / across;
  const down = Math.ceil(n / across);
  const h = Math.min(down === 1 ? 300 : 999, (body.h - 42 * (down - 1)) / down);
  const y0 = body.y + (body.h - h * down - 42 * (down - 1)) / 2;
  // The second row goes back from right to left, so that every arrow is short.
  const at = cards.map((_, i): Box => { const r = Math.floor(i / across); const c = r % 2 ? across - 1 - (i % across) : i % across; return { x: body.x + c * (w + gap), y: y0 + r * (h + 42), w, h }; });
  cards.forEach((c, i) => {
    put(c, at[i], { badge: String(i + 1), row: false });
    if (i) out.push(arrow(`${c.id}-arrow`, edge(at[i - 1], mid(at[i]), 7), edge(at[i], mid(at[i - 1]), 7), 'primary'));
  });
}
function cycle(cards: (Card & { id: string })[], body: Box, put: Put, out: SlideElement[], visual: (Visual & { id: string }) | undefined, show: (v: Visual & { id: string }, box: Box) => void, icon?: string) {
  const n = cards.length;
  const w = n > 4 ? 236 : 254, h = Math.min(108, body.h / 3.4);
  const c = mid(body);
  const at = cards.map((_, i): Box => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return { x: c.x + Math.cos(a) * 312 - w / 2, y: c.y + Math.sin(a) * (body.h - h) * 0.5 - h / 2, w, h }; });
  if (n === 3) { at[1].y = at[2].y = body.y + body.h - h; }
  const hub: Box = { x: c.x - 90, y: n === 3 ? c.y - 48 : c.y - 74, w: 180, h: 148 };
  if (visual) show(visual, hub);
  else out.push({ id: 'hub-ring', type: 'shape', shape: 'ring', x: c.x - 70, y: hub.y + 4, w: 140, h: 140, tone: 'primary', filled: false }, { id: 'hub', type: 'icon', name: icon ?? 'cycle', x: c.x - 36, y: hub.y + 38, w: 72, h: 72, tone: 'primary', plate: 'none' });
  cards.forEach((card, i) => {
    put(card, at[i], { badge: String(i + 1), row: true });
    const next = at[(i + 1) % n];
    out.push(arrow(`${card.id}-arrow`, edge(at[i], mid(next), 10), edge(next, mid(at[i]), 10), card.tone, 0.24));
  });
}
function timeline(cards: (Card & { id: string })[], body: Box, put: Put, out: SlideElement[]) {
  const n = cards.length;
  const step = body.w / n;
  const y = body.y + body.h / 2;
  const w = Math.min(300, step * (n > 3 ? 1.72 : 0.94)), h = body.h / 2 - 34;
  out.push({ id: 'time', type: 'line', x: body.x, y, w: body.w, h: 0, tone: 'muted', arrow: true });
  cards.forEach((c, i) => {
    const x = body.x + step * (i + 0.5);
    const up = i % 2 === 0;
    const box: Box = { x: Math.max(40, Math.min(960 - w, x - w / 2)), y: up ? body.y : y + 34, w, h };
    out.push({ id: `${c.id}-stem`, type: 'line', x, y: up ? y - 34 : y + 9, w: 0, h: 25, tone: c.tone!, arrow: false }, { id: `${c.id}-dot`, type: 'shape', shape: 'ellipse', x: x - 9, y: y - 9, w: 18, h: 18, tone: c.tone!, filled: true });
    put(c, box, { row: true });
  });
}
/** A picture made of icons, for a first page without a drawing. */
function scene(out: SlideElement[], box: Box, icons: string[]) {
  const [main = 'sparkles', ...rest] = [...new Set(icons)];
  const s = Math.min(box.w, box.h);
  const x = box.x + (box.w - s) / 2, y = box.y + (box.h - s) / 2;
  out.push({ id: 'art-blob', type: 'shape', shape: 'blob', x, y, w: s, h: s, tone: 'primary', filled: true }, { id: 'art', type: 'icon', name: main, x: x + s * 0.27, y: y + s * 0.27, w: s * 0.46, h: s * 0.46, tone: 'primary', plate: 'none' });
  const spots = [[0.02, 0.06], [0.76, 0.12], [0.7, 0.76], [0.04, 0.72]];
  rest.slice(0, 4).forEach((name, i) => out.push({ id: `art${i}`, type: 'icon', name, x: x + s * spots[i][0], y: y + s * spots[i][1], w: s * 0.21, h: s * 0.21, tone: COLOURS[(i + 1) % COLOURS.length], plate: 'solid' }));
  for (const e of out) if (e.id.startsWith('art')) Object.assign(e, round(e));
}

/* ---------- From plain sentences ---------- */
/** "Magma is melted rock" becomes a card called Magma. A sentence that names nothing stays whole. */
export function pointCard(point: string, id: string, max = 170): Part {
  const text = point.trim();
  // A website can be the name of a card too: "britannica.com: A volcano is …". A long one may break before its dots.
  const site = text.match(/^((?:[a-z0-9-]+\.)+[a-z]{2,8}):\s+(.{4,})$/s);
  if (site) return { kind: 'card', id, title: site[1].replace(/\./g, '\u200b.'), text: shortText(site[2], max) };
  const label = text.match(/^([^:.!?$]{2,34}):\s+(.{4,})$/s);
  if (label) return { kind: 'card', id, title: shortText(label[1], 48), text: shortText(up(label[2]), max) };
  const named = text.match(/^(?:The |An? )?((?:[\p{L}’'-]+ ){0,2}[\p{L}’'-]+) (?:is|are|means) ((?!the (?:same|only)|not |also |now |then |very |so )[^]{12,})$/u);
  if (named && !/^(?:it|this|that|these|those|they|he|she|we|you|there|here|what|which|who|one|some|many|most|all|each|every|if|when|because|but|and|so)\b/i.test(named[1]) && !/\b(?:which|that|who|when|if|and|to|of|in|can|will)\b/i.test(named[1])) return { kind: 'card', id, title: shortText(up(named[1]), 48), text: shortText(up(named[2]), max) };
  return { kind: 'card', id, text: shortText(text, max) };
}
const up = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** One strong sentence for the top of a page, when the first point is short enough. */
export function fromPoints({ title, points, page, picture, credit, first, prefix = 'point' }: { title: string; points: string[]; page: number; picture?: { src: string; alt: string }; credit?: string; first?: boolean; prefix?: string }): SlideContent {
  const kept = points.slice(0, 6);
  // Six long article sentences in six small cards are unreadable. The full sentences
  // remain in the scene and teacher speech; the drawn cards use concise versions.
  const limit = kept.length > 4 ? 120 : kept.length > 2 ? 150 : 190;
  const visual: Part[] = picture ? [{ kind: 'picture', id: 'picture', ...picture }] : [];
  const ordered = /\b(?:steps?|stages?|process|how (?:it|they|to)|order|works?)\b/i.test(title);
  if (first && kept.length) {
    const [lead, ...rest] = kept;
    const content = layOut({ title, lead: shortText(lead, 150), ground: groundFor(page), credit, parts: [...rest.slice(0, 3).map((p, i) => pointCard(p, `${prefix}${i + 1}`, limit)), ...visual] });
    // The first sentence is the big line of the page, and the class points at it by this name.
    return { ...content, elements: content.elements.map((e) => (e.id === 'lead' ? { ...e, id: `${prefix}0` } : e)) };
  }
  return layOut({ title, layout: ordered && !picture ? 'steps' : 'cards', ground: groundFor(page), credit, parts: [...kept.map((p, i) => pointCard(p, `${prefix}${i}`, limit)), ...visual] });
}
/** Lists with dots from older lessons are shown in the new way. The saved lesson itself is not changed. */
export function renew(content: SlideContent, page: number): SlideContent {
  const has = (id: string) => content.elements.find((e) => e.id === id);
  const title = has('title');
  if (!has('mark0') || !has('point0') || title?.type !== 'text' || content.background !== 'paper') return content;
  // How long the lesson takes is not something to learn, so it leaves the page.
  const lines = content.elements.flatMap((e) => (e.type === 'text' && /^point\d+$/.test(e.id) && !/^(?:this|the) (?:lesson|class) (?:is|takes)\b.*\bminutes?\b/i.test(e.text) ? [{ id: e.id, text: e.text }] : []));
  if (!lines.length) return content;
  const picture = has('picture');
  const credit = has('credit');
  const next = fromPoints({ title: title.text, points: lines.map((l) => l.text), page, first: page === 0 && lines.length <= 4, ...(picture?.type === 'image' ? { picture: { src: picture.src, alt: picture.alt } } : {}), ...(credit?.type === 'text' ? { credit: credit.text } : {}) });
  // The class points at these names, so every line keeps the one it had.
  return { ...next, elements: next.elements.map((e) => { const at = e.id.match(/^point(\d+)$/); return at ? { ...e, id: lines[+at[1]].id } : e; }) };
}
/** The same for a whole lesson. A lesson without old pages comes back as it is. */
export function renewCourse(course: Course): Course {
  let changed = false;
  const scenes = course.scenes.map((s, i) => {
    if (s.content?.type !== 'slide') return s;
    const content = renew(s.content, i);
    if (content === s.content) return s;
    changed = true;
    return { ...s, content };
  });
  return changed ? { ...course, scenes } : course;
}

/* ---------- Checks on free arrangements ---------- */
const solid = (e: SlideElement) => e.type !== 'shape' && e.type !== 'line' && !(e.type === 'icon');
/** What is wrong with a slide that a model placed by itself, in words it understands. */
export function faultsIn(elements: SlideElement[]): string[] {
  const out: string[] = [];
  const list = elements.filter(solid);
  for (const e of elements) if (e.x < 0 || e.y < 0 || e.x + e.w > 1000 || e.y + e.h > 563) out.push(`"${e.id}" goes past the edge of the 1000 by 563 page`);
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (w <= 4 || h <= 4 || (a.type === 'card' && !a.text && !a.title && !a.big) || (b.type === 'card' && !b.text && !b.title && !b.big)) return;
    if ((w * h) / Math.min(a.w * a.h, b.w * b.h) > 0.12) out.push(`"${a.id}" and "${b.id}" lie on top of each other`);
  }));
  for (const e of list) if (e.type === 'text' && e.text.length * e.size * 0.5 * e.size * 1.35 > e.w * e.h * 1.35) out.push(`the words of "${e.id}" do not fit in its box`);
  return [...new Set(out)].slice(0, 8);
}
