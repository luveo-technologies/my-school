/** Turns what a teacher wants to put on the board into shapes with places, so that words, boxes and arrows never collide. */
import type { BoardShape, Tone } from '@/types';

export interface BoardStep {
  /** Lines of handwriting. A line that is only `$...$` is written as a formula. */
  write?: string[];
  /** Boxes with an arrow from each one to the next. With `loop` the last one goes back to the first. */
  flow?: string[];
  loop?: boolean;
  /** Free shapes, for a drawing. */
  draw?: BoardShape[];
  tone?: Tone;
  say: string;
  si?: string;
}
export interface DrawnStep { clear: boolean; shapes: BoardShape[]; say: string; si?: string }
const COLOURS: Tone[] = ['primary', 'coral', 'emerald', 'amber', 'sky', 'violet'];
const WIDE = 880, LEFT = 60, LOW = 536;
/** Rough width of handwriting, good enough to choose a size. */
const width = (text: string, size: number) => text.replace(/\$[^$]*\$/g, (m) => m.slice(1, -1).replace(/\\[a-z]+|[{}^_]/gi, '')).length * size * 0.44;

export function drawBoard(steps: BoardStep[]): DrawnStep[] {
  let y = 48;
  let first = true;
  /** Each board from its first step to its last, and how far down it is used. */
  const boards: { steps: DrawnStep[]; end: number; free: boolean }[] = [];
  const out = steps.map(({ write = [], flow = [], loop, draw = [], tone, say, si }) => {
    const need = write.length * 62 + (flow.length ? (flow.length > 4 || loop ? 330 : 160) : 0);
    // A new board when the rest does not fit, or when a free drawing needs the whole board.
    const clear = first || y + need > LOW || (!!draw.length && y > 60 && draw.some((s) => 'y' in s && s.y < y - 30));
    if (clear) y = 48;
    first = false;
    const shapes: BoardShape[] = [];
    write.forEach((text, i) => {
      const formula = text.match(/^\s*\$([^$]+)\$\s*$/);
      const size = formula ? 40 : Math.max(26, Math.min(i === 0 && y < 60 ? 46 : 38, (WIDE / Math.max(1, width(text, 1))) * 0.96));
      if (formula) shapes.push({ kind: 'formula', x: LEFT + 20, y, tex: formula[1], size, tone: tone ?? 'primary' });
      else shapes.push({ kind: 'text', x: LEFT, y, text, size, tone: tone ?? 'ink' });
      if (!formula && i === 0 && y < 60) shapes.push({ kind: 'mark', mark: 'under', x: LEFT, y: y + size * 1.24, w: Math.min(WIDE, width(text, size) * 1.04), h: 8, tone: tone ?? 'coral' });
      y += formula ? 74 : 62;
    });
    if (flow.length) {
      const n = Math.min(8, flow.length);
      const parts = flow.slice(0, n);
      if (loop && n > 2) {
        const cy = y + (LOW - y) / 2, ry = (LOW - y) / 2 - 42;
        const at = parts.map((_, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return { x: 500 + Math.cos(a) * 310, y: cy + Math.sin(a) * ry }; });
        const w = 216, h = 76;
        parts.forEach((text, i) => box(shapes, at[i].x - w / 2, at[i].y - h / 2, w, h, text, COLOURS[i % COLOURS.length]));
        at.forEach((a, i) => join(shapes, a, at[(i + 1) % n], w, h, 34, COLOURS[i % COLOURS.length]));
        y = LOW;
      } else {
        const across = n <= 4 ? n : Math.ceil(n / 2);
        const gap = 62, w = (WIDE - gap * (across - 1)) / across, h = n > across ? 100 : 122;
        const at = parts.map((_, i) => { const r = Math.floor(i / across); const c = r % 2 ? across - 1 - (i % across) : i % across; return { x: LEFT + c * (w + gap) + w / 2, y: y + 16 + h / 2 + r * (h + 72) }; });
        parts.forEach((text, i) => {
          if (i) join(shapes, at[i - 1], at[i], w, h, 0, 'muted');
          box(shapes, at[i].x - w / 2, at[i].y - h / 2, w, h, text, COLOURS[i % COLOURS.length]);
        });
        y += (n > across ? 2 * h + 72 : h) + 44;
      }
    }
    shapes.push(...draw);
    for (const s of draw) y = Math.max(y, ('y2' in s ? Math.max(s.y1, s.y2) : 'r' in s ? s.y + s.r : 'h' in s ? s.y + s.h : 'size' in s ? s.y + s.size * 1.3 : 0) + 20);
    const step: DrawnStep = { clear, shapes, say, si };
    if (clear) boards.push({ steps: [], end: 0, free: false });
    const board = boards.at(-1)!;
    board.steps.push(step);
    board.end = y;
    board.free ||= !!draw.length;
    return step;
  });
  // A few words at the top of an empty board look lost, so they move towards the middle.
  for (const { steps: list, end, free } of boards) {
    const down = Math.round(Math.max(0, LOW - end) * 0.42);
    if (!free && down > 12) for (const s of list) s.shapes = s.shapes.map((shape) => (shape.kind === 'arrow' ? { ...shape, y1: shape.y1 + down, y2: shape.y2 + down } : 'y' in shape ? { ...shape, y: shape.y + down } : shape));
  }
  return out;
}
function box(out: BoardShape[], x: number, y: number, w: number, h: number, text: string, tone: Tone) {
  // Two lines at most. The size follows the longest word, so that nothing leaves the box.
  const longest = Math.max(...text.split(/\s+/).map((p) => width(p, 1)), 0.1);
  const size = Math.max(17, Math.min(h > 110 ? 40 : 31, (w - 22) / longest, ((w - 22) * 2.1) / Math.max(1, width(text, 1))));
  const lines = Math.min(3, Math.ceil(width(text, size) / (w - 24)));
  out.push({ kind: 'rect', x, y, w, h, tone, filled: true }, { kind: 'text', x: x + 8, y: y + (h - lines * size * 1.2) / 2, text, size, tone: 'ink', w: w - 16, align: 'center' });
}
/** An arrow from the side of one box to the side of the next. */
function join(out: BoardShape[], a: { x: number; y: number }, b: { x: number; y: number }, w: number, h: number, bend: number, tone: Tone) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const k = Math.min((w / 2 + 9) / (Math.abs(dx) || 1e-6), (h / 2 + 9) / (Math.abs(dy) || 1e-6));
  if (k >= 0.5) return;
  out.push({ kind: 'arrow', x1: a.x + dx * k, y1: a.y + dy * k, x2: b.x - dx * k, y2: b.y - dy * k, tone, ...(bend ? { bend } : {}) });
}
/** A bent or straight arrow as a path. */
export const arrowPath = (s: Extract<BoardShape, { kind: 'arrow' }>): string => {
  if (!s.bend) return `M${s.x1} ${s.y1}L${s.x2} ${s.y2}`;
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1, len = Math.hypot(dx, dy) || 1;
  return `M${s.x1} ${s.y1}Q${(s.x1 + s.x2) / 2 + (dy / len) * s.bend * 2} ${(s.y1 + s.y2) / 2 - (dx / len) * s.bend * 2} ${s.x2} ${s.y2}`;
};
/** Marks as strokes of one pen. */
export function markPath({ mark, x, y, w, h }: Extract<BoardShape, { kind: 'mark' }>): string {
  if (mark === 'tick') return `M${x} ${y + h * 0.55}L${x + w * 0.36} ${y + h}L${x + w} ${y}`;
  if (mark === 'cross') return `M${x} ${y}L${x + w} ${y + h}M${x + w} ${y}L${x} ${y + h}`;
  if (mark === 'under') return `M${x} ${y + h * 0.4}C${x + w * 0.3} ${y - h * 0.3} ${x + w * 0.6} ${y + h * 1.2} ${x + w} ${y + h * 0.3}`;
  if (mark === 'star') return [...Array(6)].map((_, i) => { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; return `${i ? 'L' : 'M'}${(x + w / 2 + (Math.cos(a) * w) / 2).toFixed(1)} ${(y + h / 2 + (Math.sin(a) * h) / 2).toFixed(1)}`; }).join('');
  return `M${x + w * 0.62} ${y - 4}C${x + w * 0.16} ${y - 10} ${x - 12} ${y + h * 0.2} ${x - 6} ${y + h * 0.58}C${x} ${y + h * 1.12} ${x + w * 0.5} ${y + h * 1.08} ${x + w * 0.76} ${y + h}C${x + w * 1.1} ${y + h * 0.8} ${x + w * 1.08} ${y + h * 0.12} ${x + w * 0.46} ${y - 8}`;
}
