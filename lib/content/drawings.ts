/** Pictures the app draws itself, with code: one for every maths topic, one for each common school subject, and a map of any lesson. */
import type { PracticeTopic } from '@/lib/math/generators';
import { LABS } from './labs';
import { pictureOf } from './svg';

export interface Picture { src: string; alt: string; source?: { title: string; url: string } }
const INK = '#121845', BLUE = '#2747E6', IRIS = '#93A8FF', CORAL = '#FF9478', SUN = '#FFC83D', MINT = '#58DCB5', SKY = '#76CDFF', SOFT = '#D5DEFF', GREY = '#6B7394', RED = '#D93A2B', GREEN = '#15803D';
const esc = (s: string | number) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const word = (x: number, y: number, s: string | number, size = 17, fill = INK, more = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" font-weight="600" ${more}>${esc(s)}</text>`;
const box = (x: number, y: number, w: number, h: number, fill: string, r = 8, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
const dot = (x: number, y: number, r: number, fill: string, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
const line = (d: string, stroke = INK, width = 4, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const shape = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const tip = (x: number, y: number, angle: number, fill: string, s = 11) => `<path d="M0 0L${-s * 1.5} ${-s * 0.75}L${-s * 1.5} ${s * 0.75}z" fill="${fill}" transform="translate(${x} ${y}) rotate(${(angle * 180) / Math.PI})"/>`;
const arrow = (x1: number, y1: number, x2: number, y2: number, stroke = INK, width = 4) => { const a = Math.atan2(y2 - y1, x2 - x1); return line(`M${x1} ${y1}L${(x2 - Math.cos(a) * 12).toFixed(1)} ${(y2 - Math.sin(a) * 12).toFixed(1)}`, stroke, width) + tip(x2, y2, a, stroke, 9 + width * 0.6); };
const many = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
/** One slice of a circle, from `a` to `b`, counted in whole turns from the top. */
const slice = (x: number, y: number, r: number, a: number, b: number, fill: string) => { const p = (t: number) => `${(x + r * Math.sin(t * 2 * Math.PI)).toFixed(1)} ${(y - r * Math.cos(t * 2 * Math.PI)).toFixed(1)}`; return shape(`M${x} ${y}L${p(a)}A${r} ${r} 0 ${b - a > 0.5 ? 1 : 0} 1 ${p(b)}z`, fill, `stroke="#fff" stroke-width="3"`); };
const curve = (n: number, f: (i: number) => [number, number]) => `M${Array.from({ length: n + 1 }, (_, i) => f(i).map((v) => v.toFixed(1)).join(' ')).join('L')}`;
const picture = (alt: string, body: string, w = 400, h = 400): Picture => ({ alt, src: pictureOf(`<svg viewBox="0 0 ${w} ${h}">${box(0, 0, w, h, '#F3F6FF', 22)}${body}</svg>`)! });

const MATHS: Record<PracticeTopic, () => Picture> = {
  'algebraic-fractions': () => picture('A half and a third of a circle are cut into sixths. Together they are five sixths.', [
    slice(105, 100, 62, 0, 0.5, IRIS), slice(105, 100, 62, 0.5, 1, '#E4EAFF'), word(105, 192, '½ = 3 sixths', 18),
    slice(295, 100, 62, 0, 1 / 3, CORAL), slice(295, 100, 62, 1 / 3, 1, '#E4EAFF'), word(295, 192, '⅓ = 2 sixths', 18), word(200, 110, '+', 34),
    many(6, (i) => slice(120, 296, 76, i / 6, (i + 1) / 6, i < 3 ? IRIS : i < 5 ? CORAL : '#E4EAFF')),
    word(288, 280, '3 + 2 = 5', 24), word(288, 314, '5 sixths', 24, BLUE),
  ].join('')),
  'linear-equations': () => {
    const pan = (x: number) => line(`M${x} 112L${x - 62} 232M${x} 112L${x + 62} 232`, GREY, 2) + shape(`M${x - 74} 232h148q-10 26 -40 26h-68q-30 0 -40 -26z`, IRIS);
    const balls = (x: number, n: number, out: number) => many(n, (i) => { const gone = i >= n - out; return dot(x + (i % 4) * 25, 218 - Math.floor(i / 4) * 25, 10.5, gone ? '#fff' : CORAL, gone ? `stroke="${CORAL}" stroke-width="2.5" stroke-dasharray="4 4"` : ''); });
    return picture('A balance scale. One pan holds x and 5 balls, the other holds 12 balls. Taking 5 from both pans keeps it level.', [
      word(200, 52, 'x + 5 = 12', 28), shape('M200 98L216 316H184z', GREY), box(130, 312, 140, 14, GREY, 7), line('M92 112H308', INK, 8), dot(200, 112, 10, SUN),
      pan(92), pan(308), box(30, 184, 44, 44, BLUE, 8), word(52, 214, 'x', 24, '#fff'), many(5, (i) => dot(92 + (i % 3) * 25, 218 - Math.floor(i / 3) * 25, 10.5, '#fff', `stroke="${CORAL}" stroke-width="2.5" stroke-dasharray="4 4"`)), balls(270, 12, 5),
      word(200, 366, 'Take 5 from both: x = 7', 21, BLUE),
    ].join(''));
  },
  'simultaneous-equations': () => {
    const tile = (x: number, y: number, s: string, fill: string, ink = INK) => box(x, y, 72, 56, fill, 10) + word(x + 36, y + 37, s, 25, ink);
    return picture('Two equations are added. Plus y and minus y make zero, so 2x is 8 and x is 4.', [
      tile(48, 52, 'x', SOFT), tile(142, 52, '+ y', MINT), word(248, 90, '=', 28), tile(278, 52, '7', '#fff'),
      tile(48, 132, 'x', SOFT), tile(142, 132, '− y', CORAL), word(248, 170, '=', 28), tile(278, 132, '1', '#fff'),
      word(24, 172, '+', 28), line('M40 208H360', INK, 3), tile(48, 228, '2x', IRIS), tile(142, 228, '0', '#fff'), word(248, 266, '=', 28), tile(278, 228, '8', '#fff'),
      line('M138 46V194M218 46V194', GREY, 2, 'stroke-dasharray="6 6"'), word(200, 326, '+ y and − y make zero', 20, GREY), word(200, 364, 'x = 4', 26, BLUE),
    ].join(''));
  },
  inequalities: () => {
    const at = (n: number) => 200 + n * 42;
    const arc = (n: number, y: number, fill: string) => line(`M${at(n)} 214C${at(n)} ${y} ${at(-n)} ${y} ${at(-n) - 1} 202`, fill, 3) + tip(at(-n), 214, Math.PI / 2, fill, 9);
    return picture('A number line. Turned over at zero, 2 goes to −2 and 3 goes to −3, so their order changes.', [
      word(200, 52, 'Multiply by −1: the line turns over', 19), arc(3, 58, CORAL), arc(2, 108, BLUE), line('M24 232H376', INK, 3), many(9, (i) => line(`M${at(i - 4)} 225V239`, INK, 3) + word(at(i - 4), 264, i - 4 < 0 ? `−${4 - i}` : i - 4, 18)),
      ...[2, -2].map((n) => dot(at(n), 232, 9, BLUE)), ...[3, -3].map((n) => dot(at(n), 232, 9, CORAL)),
      word(108, 330, '−2 > −3', 28), word(300, 330, '2 < 3', 28), arrow(238, 321, 180, 321, GREY, 3), word(200, 372, 'So the sign turns too', 18, GREY),
    ].join(''));
  },
  formulae: () => picture('A rectangle 5 long and 3 wide. The same rule works with numbers and with letters.', [
    box(80, 58, 240, 144, SOFT, 4, `stroke="${BLUE}" stroke-width="4"`), many(4, (i) => line(`M${128 + i * 48} 58V202`, IRIS, 2)), many(2, (i) => line(`M80 ${106 + i * 48}H320`, IRIS, 2)),
    word(200, 42, 'l = 5', 21), word(361, 137, 'w = 3', 19), box(40, 232, 320, 58, '#fff', 12), word(200, 270, '16 = 2 × (5 + 3)', 25), arrow(200, 294, 200, 322, GREY, 3), box(40, 326, 320, 54, BLUE, 12), word(200, 362, 'P = 2 × (l + w)', 25, '#fff'),
  ].join('')),
  graphs: () => {
    const X = (x: number) => 70 + x * 72, Y = (y: number) => 340 - y * 34;
    return picture('The line y = 2x + 1. It starts at 1 on the y-axis and climbs 2 for each step to the right.', [
      many(9, (i) => line(`M70 ${Y(i)}H376`, '#D9E0F4', 1.5)), many(5, (i) => line(`M${X(i)} 52V340`, '#D9E0F4', 1.5)), arrow(70, 340, 386, 340, INK, 3), arrow(70, 340, 70, 34, INK, 3),
      many(3, (i) => line(`M${X(i)} ${Y(2 * i + 1)}H${X(i + 1)}V${Y(2 * i + 3)}`, CORAL, 4) + word(X(i) + 36, Y(2 * i + 1) + 21, '1', 17, RED) + word(X(i + 1) + 14, Y(2 * i + 2) + 6, '2', 17, RED)),
      line(`M${X(0)} ${Y(1)}L${X(3.4)} ${Y(7.8)}`, BLUE, 5), many(4, (i) => dot(X(i), Y(2 * i + 1), 7, BLUE)), dot(X(0), Y(1), 10, SUN, `stroke="${INK}" stroke-width="3"`), word(31, Y(1) + 5, 'c = 1', 15), word(150, 74, 'y = 2x + 1', 24, BLUE), many(4, (i) => word(X(i), 364, i, 16, GREY)), word(374, 366, 'x', 18), word(50, 48, 'y', 18),
    ].join(''));
  },
  statistics: () => {
    const pile = (x: number, base: number, n: number, fill: string) => many(n, (i) => box(x, base - 15 - i * 16, 60, 14, fill, 4)) + word(x + 30, base + 22, n, 19);
    return picture('Piles of 2, 9 and 4 are put together and shared again as three piles of 5. The mean is 5.', [
      pile(50, 180, 2, CORAL), pile(170, 180, 9, IRIS), pile(290, 180, 4, SUN), word(200, 230, '2 + 9 + 4 = 15, shared by 3', 18, GREY), arrow(200, 238, 200, 262, GREY, 3),
      pile(50, 352, 5, MINT), pile(170, 352, 5, MINT), pile(290, 352, 5, MINT), line('M30 268H370', BLUE, 3, 'stroke-dasharray="8 7"'), word(352, 258, 'mean', 16, BLUE),
    ].join(''));
  },
  'word-problems': () => picture('The words 3 pens, a Rs. 50 book and Rs. 200 in a sentence become 3p + 50 = 200.', [
    box(26, 40, 348, 122, '#fff', 14), arrow(62, 92, 74, 232, RED, 3), arrow(250, 92, 226, 232, GREEN, 3), arrow(190, 142, 312, 232, BLUE, 3),
    box(40, 58, 84, 36, CORAL), word(82, 83, '3 pens', 20), word(149, 83, 'and', 20), box(176, 58, 184, 36, MINT), word(268, 83, 'a Rs. 50 book', 20), word(106, 135, 'cost', 20), box(136, 110, 100, 36, IRIS), word(186, 135, 'Rs. 200', 20), word(306, 135, 'together.', 20),
    box(50, 238, 84, 62, CORAL, 12), word(92, 278, '3p', 27), word(150, 279, '+', 28), box(166, 238, 72, 62, MINT, 12), word(202, 278, '50', 27), word(260, 279, '=', 28), box(280, 238, 80, 62, IRIS, 12), word(320, 278, '200', 27), word(200, 350, 'p is the price of one pen', 19, GREY),
  ].join('')),
};

const lamp = (x: number, y: number, on: boolean) => dot(x, y, 15, on ? SUN : '#fff', `stroke="${INK}" stroke-width="3"`);
const SUBJECTS: Record<string, () => Picture> = {
  photosynthesis: () => picture('A leaf takes in light, water and carbon dioxide. It makes sugar and gives out oxygen.', [
    dot(66, 66, 34, SUN), many(8, (i) => { const a = (i * Math.PI) / 4; return line(`M${66 + 44 * Math.cos(a)} ${66 + 44 * Math.sin(a)}L${66 + 56 * Math.cos(a)} ${66 + 56 * Math.sin(a)}`, SUN, 6); }), arrow(108, 108, 158, 156, '#C98A00', 5), word(158, 118, 'Light', 18),
    shape('M108 236C140 140 260 130 318 172C300 262 190 306 108 236z', MINT), line('M112 236C180 236 250 210 306 176M168 232L190 184M212 220L240 168M176 232L214 268M228 212L268 238', GREEN, 4), line('M108 236C92 262 88 300 88 340', GREEN, 8), box(170, 190, 86, 34, '#fff', 17), word(213, 214, 'Sugar', 20),
    arrow(62, 372, 62, 300, '#1F7DB8', 5), word(118, 376, 'Water', 18), arrow(372, 120, 318, 158, GREY, 5), word(312, 100, 'Carbon dioxide', 18), arrow(296, 252, 346, 312, BLUE, 5), word(334, 342, 'Oxygen', 18, BLUE),
  ].join('')),
  particles: () => picture('In a solid the particles touch in rows. In a liquid they touch but move. In a gas they are far apart.', (['Solid', 'Liquid', 'Gas'] as const).map((name, k) => {
    const x = 18 + k * 125;
    const at: [number, number][] = k === 0 ? Array.from({ length: 16 }, (_, i) => [18 + (i % 4) * 26, 196 - Math.floor(i / 4) * 26]) : k === 1 ? [[17, 197], [44, 194], [71, 198], [97, 195], [30, 171], [57, 169], [85, 171], [18, 147], [46, 144], [74, 146], [98, 148], [32, 121], [62, 119]] : [[22, 40], [80, 66], [40, 104], [94, 128], [24, 168], [70, 180]];
    return box(x, 96, 114, 214, '#fff', 12, `stroke="${IRIS}" stroke-width="3"`) + at.map(([a, b]) => dot(x + a, 96 + b, 12, [BLUE, SKY, CORAL][k]) + (k === 2 ? line(`M${x + a - 9} ${96 + b + 14}l-7 7`, GREY, 2.5) : '')).join('') + word(x + 57, 340, name, 21);
  }).join('') + arrow(60, 56, 340, 56, RED, 5) + word(200, 42, 'Heat', 19, RED) + word(200, 376, 'Same particles, more movement', 17, GREY)),
  circuit: () => picture('A battery, a switch and a lamp in one loop. Current flows only when the loop is closed.', [
    line('M80 116H156M244 116H320V292H226M174 292H80V116', INK, 5), line('M156 116L238 116', CORAL, 7), dot(156, 116, 8, INK), dot(244, 116, 8, INK), word(200, 84, 'Switch (closed)', 18),
    line('M186 262V322', INK, 5), line('M212 276V308', INK, 9), word(168, 262, '+', 24, RED), word(236, 266, '−', 24, BLUE), word(200, 354, 'Battery', 18), dot(320, 204, 40, '#FFE9A8'), dot(320, 204, 28, SUN, `stroke="${INK}" stroke-width="4"`), line('M306 190L334 218M334 190L306 218', INK, 4), word(276, 162, 'Lamp', 18),
    tip(80, 188, -Math.PI / 2, BLUE, 15), tip(286, 116, 0, BLUE, 13), tip(120, 292, Math.PI, BLUE, 13), word(140, 194, 'Current', 18, BLUE),
  ].join('')),
  orbit: () => picture('Planets go round the Sun. The near ones have short paths and the far ones have long paths.', [
    shape('M0 22Q0 0 22 0H378Q400 0 400 22V378Q400 400 378 400H22Q0 400 0 378z', INK), many(26, (i) => dot((i * 97 + 31) % 396, (i * 151 + 17) % 396, 1.4, '#fff', 'opacity=".7"')),
    ...[[70, 0.6, 7, '#C9C2B8', 'Mercury'], [104, 3.6, 11, '#F2C879', 'Venus'], [142, 5.35, 12, SKY, 'Earth'], [180, 2.25, 9, CORAL, 'Mars']].map(([r, a, s, fill, name]) => { const x = 200 + Number(r) * Math.cos(Number(a)), y = 200 + Number(r) * Math.sin(Number(a)); return dot(200, 200, Number(r), 'none', `stroke="#5B66A8" stroke-width="2"`) + dot(x, y, Number(s), String(fill)) + word(x, y + Number(s) + 19, String(name), 15, '#fff'); }),
    dot(200, 200, 34, SUN), word(200, 206, 'Sun', 18),
  ].join('')),
  ecosystem: () => picture('A pyramid: many plants feed fewer rabbits, and they feed only a few foxes and one eagle.', [
    ...[['Grass', '1 000 kg', MINT], ['Rabbits', '100 kg', SUN], ['Foxes', '10 kg', CORAL], ['Eagle', '1 kg', IRIS]].map(([name, kg, fill], i) => { const y = 296 - i * 74, a = 26 + i * 37, b = a + 37; return shape(`M${a} ${y + 68}H${400 - a}L${400 - b} ${y}H${b}z`, fill) + word(200, y + (i === 3 ? 34 : 32), name, i === 3 ? 18 : 20) + word(200, y + 55, kg, 16); }),
    word(200, 42, 'Each level feeds the one above it', 18, GREY),
  ].join('')),
  volcano: () => picture('Inside a volcano: magma rises from its chamber through the vent and leaves the crater as lava and ash.', [
    dot(200, 72, 36, '#A9AFC6'), dot(162, 60, 26, '#BFC4D6'), dot(240, 56, 30, '#BFC4D6'), word(312, 66, 'Ash', 19), shape('M22 318L160 126H240L378 318z', '#B48A6C'), shape('M66 256L118 184H282L334 256L378 318H22z', '#9C7255'), shape('M0 318H400V378Q400 400 378 400H22Q0 400 0 378z', '#6E5140'),
    shape('M186 126H214L218 338H182z', '#FF6B3D'), shape('M96 356C96 326 304 326 304 356S96 386 96 356z', '#FF6B3D'), line('M208 128C250 170 252 196 296 246', '#FF6B3D', 11), line('M184 116L172 96M200 112V90M216 116L230 96', '#FF6B3D', 6), word(200, 364, 'Magma chamber', 18, INK), word(340, 206, 'Lava', 19), word(126, 250, 'Vent', 17, '#fff'), arrow(150, 244, 180, 244, '#fff', 3), word(84, 128, 'Crater', 18), arrow(118, 122, 162, 124, INK, 3),
  ].join('')),
  binary: () => {
    const bits = [0, 1, 0, 0, 1, 1, 0, 1];
    return picture('Eight lamps worth 128, 64, 32, 16, 8, 4, 2 and 1. The lamps for 64, 8, 4 and 1 are on, which makes 77.', [
      word(200, 52, 'Eight switches make one number', 19), bits.map((b, i) => { const x = 38 + i * 46.3; return (b ? dot(x, 130, 24, '#FFE9A8') : '') + lamp(x, 130, !!b) + word(x, 184, 128 >> i, 16, b ? INK : GREY) + word(x, 226, b, 26, b ? BLUE : GREY); }).join(''),
      box(40, 262, 320, 54, '#fff', 12), word(200, 297, '64 + 8 + 4 + 1 = 77', 23), word(200, 358, '77 is the letter M', 20, BLUE),
    ].join(''));
  },
  market: () => picture('When the price is high, sellers offer more and buyers want less. The two lines meet at the fair price.', [
    arrow(66, 340, 384, 340, INK, 3), arrow(66, 340, 66, 34, INK, 3), word(228, 374, 'How many mangoes', 18), word(38, 190, 'Price', 18, INK, 'transform="rotate(-90 38 190)"'), line('M100 78C160 180 240 252 352 300', CORAL, 6), line('M100 306C200 270 290 180 348 76', BLUE, 6),
    word(130, 66, 'Buyers', 19, RED), word(318, 60, 'Sellers', 19, BLUE), line('M66 230H222V340', GREY, 2.5, 'stroke-dasharray="7 7"'), dot(222, 230, 11, SUN, `stroke="${INK}" stroke-width="3"`), word(304, 238, 'They agree', 18),
  ].join('')),
  election: () => {
    const seats = [16, 13, 10].flatMap((n, k) => Array.from({ length: n }, (_, i) => ({ a: i / (n - 1), r: 156 - k * 34 }))).sort((p, q) => p.a - q.a);
    return picture('A half circle of 39 seats. The party with most votes gets most seats.', [
      word(200, 50, 'Votes become seats', 21), seats.map(({ a, r }, i) => dot(200 - r * Math.cos(a * Math.PI), 252 - r * Math.sin(a * Math.PI), 13, i < 18 ? BLUE : i < 31 ? CORAL : SUN)).join(''), word(200, 244, '39', 34), word(200, 270, 'seats', 17, GREY),
      ...([[18, BLUE, '46%'], [13, CORAL, '33%'], [8, SUN, '21%']] as const).map(([n, fill, share], i) => box(28 + i * 120, 306, 104, 62, '#fff', 10) + dot(48 + i * 120, 326, 8, fill) + word(90 + i * 120, 332, share, 18) + word(80 + i * 120, 356, `${n} seats`, 15, GREY)),
    ].join(''));
  },
  wave: () => {
    const wave = (y: number, n: number, h: number, fill: string) => line(curve(160, (i) => [46 + i * 2, y - h * Math.sin((i / 160) * n * 2 * Math.PI)]), fill, 5);
    return picture('A low sound has long waves. A high sound has short waves. A loud sound has tall waves.', [
      ...([[88, 2, 18, BLUE, 'Low sound: long waves'], [206, 6, 18, '#0F8A6A', 'High sound: short waves'], [318, 2, 42, RED, 'Loud sound: tall waves']] as const).map(([y, n, h, fill, name]) => line(`M40 ${y}H372`, '#C6CFEF', 2) + wave(y, n, h, fill) + word(206, y - h - 14, name, 18)),
    ].join(''));
  },
  throw: () => {
    const p = (t: number): [number, number] => [40 + 320 * t, 318 - 4 * 210 * t * (1 - t)];
    return picture('A ball flies in a curve. It goes forward at one speed while gravity pulls it down.', [
      line('M20 336H380', GREEN, 6), line(curve(60, (i) => p(i / 60)), IRIS, 4, 'stroke-dasharray="3 10"'), many(7, (i) => { const [x, y] = p(i / 6); return dot(x, y, i === 3 ? 15 : 11, i === 3 ? CORAL : '#F7B9A6'); }),
      arrow(200, 108, 262, 108, BLUE, 5), word(306, 114, 'Forward', 18, BLUE), arrow(200, 126, 200, 188, RED, 5), word(200, 214, 'Gravity', 18, RED), arrow(40, 318, 78, 252, INK, 5), word(112, 300, 'Throw', 18), word(200, 376, 'Forward speed stays the same', 18, GREY), word(200, 66, 'Highest point', 18),
    ].join(''));
  },
  acid: () => {
    const colours = ['#E5342B', '#EE5A2A', '#F58029', '#F9A52B', '#FCC834', '#F2DC4B', '#C6DA4F', '#7CC45C', '#45B37D', '#2FA39C', '#2E8FBE', '#3574CF', '#4459C4', '#5743AE', '#5E3395'];
    return picture('The pH scale from 0 to 14. Lemon juice is an acid, water is neutral and soap is a base.', [
      word(200, 52, 'The pH scale', 23), colours.map((fill, i) => box(20 + i * 24, 150, 23, 62, fill, 4) + word(31.5 + i * 24, 236, i, 14)).join(''),
      ...([[2, 'Lemon'], [7, 'Water'], [10, 'Soap']] as const).map(([n, name]) => word(31.5 + n * 24, 104, name, 19) + arrow(31.5 + n * 24, 112, 31.5 + n * 24, 144, INK, 3)),
      line('M22 262H172', RED, 5), word(97, 292, 'Acid', 21, RED), line('M184 262H204', GREEN, 5), word(200, 326, 'Neutral', 19, GREEN), line('M216 262H378', '#4459C4', 5), word(297, 292, 'Base', 21, '#4459C4'), word(200, 372, 'Each step is ten times stronger', 17, GREY),
    ].join(''));
  },
  heart: () => {
    const BLOOD = '#E2463C', DARK = '#4C67D6';
    return picture('Blood goes from the heart to the lungs for oxygen, back to the heart, and then to the body.', [
      box(130, 28, 140, 56, '#FFD9D2', 28), word(200, 63, 'Lungs', 21), box(130, 316, 140, 56, '#E8ECFF', 28), word(200, 351, 'Body', 21),
      shape('M200 262C128 218 118 186 126 164C136 138 176 136 200 162z', DARK), shape('M200 262C272 218 282 186 274 164C264 138 224 136 200 162z', BLOOD), line('M200 164V256', '#fff', 4), word(168, 196, 'Right', 16, '#fff'), word(232, 196, 'Left', 16, '#fff'),
      line('M130 160C60 150 62 62 116 57', DARK, 9), tip(130, 56, 0, DARK, 15), line('M270 56C338 62 340 148 286 160', BLOOD, 9), tip(272, 164, Math.PI * 0.92, BLOOD, 15), line('M262 214C342 230 340 338 286 344', BLOOD, 9), tip(272, 344, Math.PI, BLOOD, 15), line('M130 344C58 338 58 232 118 214', DARK, 9), tip(134, 208, -0.3, DARK, 15),
      word(38, 104, 'Less', 15, DARK), word(38, 122, 'oxygen', 15, DARK), word(362, 104, 'More', 15, RED), word(362, 122, 'oxygen', 15, RED),
    ].join(''));
  },
};
export const mathsPicture = (topic: PracticeTopic): Picture => MATHS[topic]();

/** The subject whose own word comes first in the text. Nothing is better than a picture of something else. */
export function subjectPicture(text: string): Picture | null {
  const found = LABS.flatMap((l) => { const m = text.match(l.match); return m && SUBJECTS[l.id] ? [{ id: l.id, at: m.index! }] : []; }).sort((a, b) => a.at - b.at)[0];
  return found ? SUBJECTS[found.id]() : null;
}

/** Splits a name over lines, because SVG text does not do that by itself. */
function rows(text: string, max: number, most: number): string[] {
  const out: string[] = [];
  for (const w of text.split(/\s+/)) { const last = out.at(-1); if (last !== undefined && `${last} ${w}`.length <= max) out[out.length - 1] = `${last} ${w}`; else out.push(w); }
  return out.length > most ? [...out.slice(0, most - 1), `${out[most - 1].slice(0, max - 1)}…`] : out;
}
/** The whole lesson on one page: its name in the middle, its parts around it, and a word or two to remember for each. */
export function mapPicture(title: string, parts: { name: string; words: string[] }[]): Picture {
  const W = 888, H = 410, cx = W / 2, cy = H / 2;
  const fills = [IRIS, CORAL, SUN, MINT, SKY, SOFT];
  const right = Math.ceil(parts.length / 2);
  const spot = parts.map((p, i) => { const onRight = i < right; const k = onRight ? i : i - right; const n = onRight ? right : parts.length - right; return { ...p, x: onRight ? W - 158 : 158, y: (H * (onRight ? k + 0.5 : n - k - 0.5)) / n, fill: fills[i % fills.length], side: onRight ? 1 : -1 }; });
  const name = rows(title, 16, 3);
  return picture(`A map of the lesson: ${title}, with ${parts.map((p) => p.name).join(', ')}.`, [
    ...spot.map((s) => line(`M${cx} ${cy}C${cx + s.side * 130} ${cy} ${s.x - s.side * 190} ${s.y} ${s.x - s.side * 100} ${s.y}`, s.fill, 7)),
    `<ellipse cx="${cx}" cy="${cy}" rx="126" ry="${46 + name.length * 14}" fill="${BLUE}"/>`, ...name.map((r, i) => word(cx, cy + 8 + (i - (name.length - 1) / 2) * 29, r, 24, '#fff')),
    ...spot.map((s) => { const lines = rows(s.name, 20, parts.length > 6 ? 2 : 3); const h = 34 + lines.length * 24 + (s.words.length ? 22 : 0); const top = s.y - h / 2; return box(s.x - 134, top, 268, h, s.fill, 16) + lines.map((r, i) => word(s.x, top + 32 + i * 24, r, 20)).join('') + (s.words.length ? word(s.x, top + h - 16, rows(s.words.join(', '), 32, 1)[0], 15) : ''); }),
  ].join(''), W, H);
}
export const DRAWN = { maths: MATHS, subjects: SUBJECTS };
