/**
 * Sums for school chapters that have no lesson of their own in the app, such as percentages or indices.
 * They are used when there is no AI: a sentence with a missing word is a poor question in maths.
 * The text is in English and Sinhala. Every sum works out its own answer.
 */
import type { AnswerMode, QuizQuestion } from '@/types';
import { seeded, shuffled, type Rng } from './generators';

export interface Sum { ask: string; /** In maths writing, without the $ signs. */ answer: string; unit: string; check: { mode: AnswerMode; statement: string; answer: string }; wrong: string[]; steps: string[] }
interface Raw { en: string; si: string; /** What the student can type. */ v: number | string; tex?: string; unit?: string; mode?: AnswerMode; wrong: (number | string)[]; steps: string[] }
type Maker = (r: Rng) => Raw;
interface Chapter { words: RegExp; /** Only for Sinhala names, because the English chapter has its own makers. */ si?: boolean; makers: Maker[] }

const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T,>(r: Rng, list: readonly T[]): T => list[Math.floor(r() * list.length)];
const round = (n: number) => Math.round(n * 1e6) / 1e6;
const show = (x: number | string) => (typeof x === 'number' ? String(round(x)) : x);
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const frac = (a: number, b: number) => { const g = gcd(a, b); return b / g === 1 ? String(a / g) : `\\frac{${a / g}}{${b / g}}`; };
const TRIPLES = [[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17], [9, 12, 15], [7, 24, 25], [12, 16, 20]] as const;

const CHAPTERS: Chapter[] = [
  { words: /percent|discount|profit|ප්‍රතිශත|වට්ටම්/i, makers: [
    (r) => { const p = pick(r, [5, 10, 15, 20, 25, 30, 40, 60]); const n = 20 * int(r, 3, 30); const v = (p * n) / 100; return { en: `Find ${p}% of ${n}.`, si: `${n}න් ${p}% සොයන්න.`, v, wrong: [n - v, v * 10, n / p, v + p], steps: [`\\frac{${p}}{100} \\times ${n}`, `= ${show(v)}`] }; },
    (r) => { const p = pick(r, [10, 20, 25, 30, 40]); const n = 100 * int(r, 4, 30); const v = n - (p * n) / 100; return { en: `A bag costs Rs. ${n}. It is sold with a discount of ${p}%. How much is paid?`, si: `බෑගයක මිල රු. ${n} කි. එය ${p}% ක වට්ටමක් සහිතව විකිණේ. ගෙවිය යුතු මුදල කීය ද?`, v, unit: 'Rs.', wrong: [(p * n) / 100, n + (p * n) / 100, n - p, v + 50], steps: [`\\frac{${p}}{100} \\times ${n} = ${(p * n) / 100}`, `${n} - ${(p * n) / 100} = ${v}`] }; },
    (r) => { const of = pick(r, [20, 25, 40, 50]); const n = int(r, 2, of - 2); const v = (n / of) * 100; return { en: `A student gets ${n} marks out of ${of}. What percentage is this?`, si: `සිසුවෙක් ලකුණු ${of}න් ${n}ක් ලබා ගනී. එය ප්‍රතිශතයක් ලෙස කීය ද?`, v, unit: '%', wrong: [n, 100 - v, Math.round((of / n) * 10), v + 5], steps: [`\\frac{${n}}{${of}} \\times 100`, `= ${show(v)}`] }; },
  ] },
  { words: /\bindices|\bindex|\bpowers?\b|exponent|දර්ශක/i, makers: [
    (r) => { const a = int(r, 2, 6), b = int(r, 2, 6); return { en: `Simplify $x^{${a}} \\times x^{${b}}$.`, si: `සුළු කරන්න: $x^{${a}} \\times x^{${b}}$`, v: `x^${a + b}`, tex: `x^{${a + b}}`, mode: 'expression', wrong: [`x^{${a * b === a + b ? a * b + 1 : a * b}}`, `2x^{${a + b}}`, `x^{${Math.abs(a - b)}}`, `2x^{${a * b}}`], steps: [`x^{${a} + ${b}}`, `= x^{${a + b}}`] }; },
    (r) => { const b = int(r, 2, 4), a = b + int(r, 2, 5); return { en: `Simplify $x^{${a}} \\div x^{${b}}$.`, si: `සුළු කරන්න: $x^{${a}} \\div x^{${b}}$`, v: `x^${a - b}`, tex: `x^{${a - b}}`, mode: 'expression', wrong: [`x^{${a + b}}`, `x^{${a * b}}`, `x^{${b}}`, `x^{${a}}`], steps: [`x^{${a} - ${b}}`, `= x^{${a - b}}`] }; },
    (r) => { const n = int(r, 2, 5), a = int(r, 2, n > 3 ? 2 : 3), b = 2; const v = n ** (a * b); return { en: `Find the value of $(${n}^{${a}})^{${b}}$.`, si: `$(${n}^{${a}})^{${b}}$ හි අගය සොයන්න.`, v, wrong: [n ** (a + b) === v ? n ** (a + b + 1) : n ** (a + b), n * a * b, n ** a, n ** a * b], steps: [`${n}^{${a} \\times ${b}} = ${n}^{${a * b}}`, `= ${v}`] }; },
  ] },
  { words: /proportion|\bratio|සමානුපාත|අනුපාත/i, makers: [
    (r) => { const one = 5 * int(r, 3, 24), a = int(r, 3, 6), b = a + int(r, 2, 6); return { en: `${a} books cost Rs. ${a * one}. What do ${b} books cost?`, si: `පොත් ${a}ක මිල රු. ${a * one} කි. පොත් ${b}ක මිල කීය ද?`, v: b * one, unit: 'Rs.', wrong: [a * one + (b - a), one, (b + 1) * one, (b - 1) * one], steps: [`${a * one} \\div ${a} = ${one}`, `${one} \\times ${b} = ${b * one}`] }; },
    (r) => { const a = int(r, 1, 4), b = a + int(r, 1, 4), k = 10 * int(r, 3, 15); const t = (a + b) * k; return { en: `Rs. ${t} is shared between Amal and Bimal in the ratio ${a} : ${b}. How much does Bimal get?`, si: `රු. ${t}ක් අමල් සහ බිමල් අතර ${a} : ${b} අනුපාතයට බෙදනු ලැබේ. බිමල්ට ලැබෙන මුදල කීය ද?`, v: b * k, unit: 'Rs.', wrong: [a * k, t / b, k, b * k + a], steps: [`${a} + ${b} = ${a + b}`, `\\frac{${b}}{${a + b}} \\times ${t}`, `= ${b * k}`] }; },
  ] },
  { words: /scientific notation|standard form|rounding|විද්‍යාත්මක අංකන|වැටයීම|වටැයීම/i, makers: [
    (r) => { const m = int(r, 11, 99), p = int(r, 3, 6); const n = m * 10 ** (p - 1); const lead = m / 10; return { en: `Write ${n.toLocaleString('en')} in scientific notation.`, si: `${n.toLocaleString('en')} විද්‍යාත්මක අංකනයෙන් ලියන්න.`, v: `${lead}*10^${p}`, tex: `${lead} \\times 10^{${p}}`, wrong: [`${m} \\times 10^{${p}}`, `${lead} \\times 10^{${p - 1}}`, `${lead} \\times 10^{${p + 1}}`, `${lead} \\times 10^{-${p}}`], steps: [`${n} = ${lead} \\times ${10 ** p}`, `= ${lead} \\times 10^{${p}}`] }; },
    (r) => { const n = int(r, 1201, 9899); const to = pick(r, [10, 100]); const v = Math.round(n / to) * to; const other = v > n ? v - to : v + to; return { en: `Round ${n} to the nearest ${to}.`, si: `${n} ආසන්න ${to}ට වටයන්න.`, v, wrong: [other, Math.round(n / 1000) * 1000 === v ? v + 2 * to : Math.round(n / 1000) * 1000, v + 3 * to, n], steps: [`${Math.min(v, other)} < ${n} < ${Math.max(v, other)}`, `${n} \\approx ${v}`] }; },
  ] },
  { words: /pythag|පයිතගරස්/i, makers: [
    (r) => { const [a, b, c] = pick(r, TRIPLES); return { en: `The two short sides of a right-angled triangle are ${a} cm and ${b} cm. How long is the longest side, in cm?`, si: `සෘජුකෝණී ත්‍රිකෝණයක සෘජුකෝණය අඩංගු පාද දෙක ${a} cm සහ ${b} cm වේ. කර්ණයේ දිග cm කීය ද?`, v: c, unit: 'cm', wrong: [a + b, b + 1 === c ? c + 2 : b + 1, c + 1, a * b], steps: [`${a}^2 + ${b}^2 = ${a * a + b * b}`, `\\sqrt{${c * c}} = ${c}`] }; },
    (r) => { const [a, b, c] = pick(r, TRIPLES); return { en: `The longest side of a right-angled triangle is ${c} cm and another side is ${b} cm. How long is the third side, in cm?`, si: `සෘජුකෝණී ත්‍රිකෝණයක කර්ණය ${c} cm ද, තවත් පාදයක් ${b} cm ද වේ. තුන්වන පාදයේ දිග cm කීය ද?`, v: a, unit: 'cm', wrong: [c - b === a ? a + 3 : c - b, c + b, a + 1, a + 2], steps: [`${c}^2 - ${b}^2 = ${a * a}`, `\\sqrt{${a * a}} = ${a}`] }; },
  ] },
  { words: /circumference|\bcircles?\b|වෘත්ත|පරිධි/i, makers: [
    (r) => { const k = int(r, 1, 6); return { en: `The radius of a circle is ${7 * k} cm. Find its circumference in cm. Use $\\pi = \\frac{22}{7}$.`, si: `වෘත්තයක අරය ${7 * k} cm වේ. එහි පරිධිය cm වලින් සොයන්න. $\\pi = \\frac{22}{7}$ ලෙස ගන්න.`, v: 44 * k, unit: 'cm', wrong: [22 * k, 154 * k * k === 44 * k ? 88 * k : 154 * k * k, 44 * k + 7, 14 * k], steps: [`2 \\times \\frac{22}{7} \\times ${7 * k}`, `= ${44 * k}`] }; },
    (r) => { const k = int(r, 1, 8); return { en: `The circumference of a circle is ${22 * k} cm. Find its diameter in cm. Use $\\pi = \\frac{22}{7}$.`, si: `වෘත්තයක පරිධිය ${22 * k} cm වේ. එහි විෂ්කම්භය cm වලින් සොයන්න. $\\pi = \\frac{22}{7}$ ලෙස ගන්න.`, v: 7 * k, unit: 'cm', wrong: [3.5 * k, 14 * k, 22 * k, 7 * k + 7], steps: [`${22 * k} \\div \\frac{22}{7}`, `= ${7 * k}`] }; },
  ] },
  { words: /\bangles?\b|\btriangles?\b|parallel lines|කෝණ|ත්‍රිකෝණ/i, makers: [
    (r) => { const a = 5 * int(r, 6, 16), b = 5 * int(r, 5, 15); const v = 180 - a - b; return { en: `Two angles of a triangle are ${a}° and ${b}°. How many degrees is the third angle?`, si: `ත්‍රිකෝණයක කෝණ දෙකක් ${a}° සහ ${b}° වේ. තුන්වන කෝණය අංශක කීය ද?`, v, unit: '°', wrong: [a + b, 360 - a - b, 180 - a, v + 10], steps: [`${a} + ${b} = ${a + b}`, `180 - ${a + b} = ${v}`] }; },
    (r) => { const a = 5 * int(r, 5, 31); const v = 180 - a; return { en: `Two angles lie next to each other on a straight line. One is ${a}°. How many degrees is the other?`, si: `සරල රේඛාවක් මත පිහිටි බද්ධ කෝණ දෙකකින් එකක් ${a}° වේ. අනෙක් කෝණය අංශක කීය ද?`, v, unit: '°', wrong: [a === 90 ? 100 : a, 360 - a, Math.abs(90 - a) || 45, v + 10], steps: [`180 - ${a}`, `= ${v}`] }; },
    (r) => { const a = 5 * int(r, 5, 14); return { en: `The two equal angles of an isosceles triangle are ${a}° each. How many degrees is the third angle?`, si: `සමද්විපාද ත්‍රිකෝණයක සමාන කෝණ එක එකක් ${a}° බැගින් වේ. තුන්වන කෝණය අංශක කීය ද?`, v: 180 - 2 * a, unit: '°', wrong: [180 - a, 2 * a === 180 - 2 * a ? a + 5 : 2 * a, 360 - 2 * a, 190 - 2 * a], steps: [`2 \\times ${a} = ${2 * a}`, `180 - ${2 * a} = ${180 - 2 * a}`] }; },
  ] },
  { words: /number pattern|sequence|progression|සංඛ්‍යා රටා|ශ්‍රේඪි/i, makers: [
    (r) => { const d = int(r, 2, 8), a = int(r, 1, 9), n = pick(r, [10, 12, 15, 20]); const v = a + (n - 1) * d; return { en: `Find term number ${n} of the pattern ${[0, 1, 2, 3].map((i) => a + i * d).join(', ')}, …`, si: `${[0, 1, 2, 3].map((i) => a + i * d).join(', ')}, … රටාවේ ${n} වන පදය සොයන්න.`, v, wrong: [a + n * d, n * d, v - d, a + 4 * d === v ? v + 1 : a + 4 * d], steps: [`${a} + (${n} - 1) \\times ${d}`, `= ${v}`] }; },
    (r) => { const d = int(r, 2, 7), c = int(r, 1, 6); const n = int(r, 5, 25), v = d * n + c; return { en: `The general term of a pattern is $${d}n + ${c}$. Which term is ${v}? Write its number.`, si: `සංඛ්‍යා රටාවක සාධාරණ පදය $${d}n + ${c}$ වේ. ${v} වන්නේ කී වන පදය ද?`, v: n, wrong: [n + d, n - 1, n + 1, d * n], steps: [`${d}n + ${c} = ${v}`, `${d}n = ${d * n}`, `n = ${n}`] }; },
  ] },
  { words: /binary|ද්විමය/i, makers: [
    (r) => { const n = int(r, 9, 31); return { en: `Write the number ${n} in binary (base two).`, si: `${n} ද්විමය සංඛ්‍යාවක් ලෙස ලියන්න.`, v: n.toString(2), wrong: [(n + 1).toString(2), (n - 1).toString(2), (n + 2).toString(2), (n - 2).toString(2)], steps: [`${n} = ${[...n.toString(2)].flatMap((b, i, l) => (b === '1' ? [String(2 ** (l.length - 1 - i))] : [])).join(' + ')}`, `= ${n.toString(2)}_{2}`] }; },
    (r) => { const n = int(r, 9, 31); const s = n.toString(2); return { en: `Write the binary number $${s}_{2}$ as an ordinary (base ten) number.`, si: `$${s}_{2}$ ද්විමය සංඛ්‍යාව දහයේ පාදයෙන් ලියන්න.`, v: n, wrong: [n + 1, n - 2, n + 4, n * 2], steps: [[...s].flatMap((b, i) => (b === '1' ? [`2^{${s.length - 1 - i}}`] : [])).join(' + '), `= ${n}`] }; },
  ] },
  { words: /(?<!algebraic )\bfractions?\b|(?<!වීජීය )භාග/i, makers: [
    (r) => { const b = pick(r, [3, 4, 5, 6]), d = b + int(r, 1, 3), a = pick(r, [1, 2, 3, 5].filter((x) => x < b && gcd(x, b) === 1)), c = pick(r, [1, 2, 3, 5, 7].filter((x) => x < d && gcd(x, d) === 1)); const n = a * d + c * b, m = b * d; return { en: `Find $\\frac{${a}}{${b}} + \\frac{${c}}{${d}}$.`, si: `$\\frac{${a}}{${b}} + \\frac{${c}}{${d}}$ අගය සොයන්න.`, v: `${n / gcd(n, m)}/${m / gcd(n, m)}`, tex: frac(n, m), wrong: [frac(a + c, b + d), frac(a * c, m), frac(a + c, m), frac(n + 1, m)], steps: [`\\frac{${a * d}}{${m}} + \\frac{${c * b}}{${m}}`, `= ${frac(n, m)}`] }; },
    (r) => { const b = pick(r, [3, 4, 5, 8]), a = pick(r, [1, 2, 3, 5, 7].filter((x) => x < b && gcd(x, b) === 1)), k = int(r, 6, 30); return { en: `Find $\\frac{${a}}{${b}}$ of ${b * k}.`, si: `${b * k}න් $\\frac{${a}}{${b}}$ක් සොයන්න.`, v: a * k, wrong: [k === a * k ? k + b : k, b * k - a * k === a * k ? a * k + k : b * k - a * k, a * b * k, a * k + b], steps: [`${b * k} \\div ${b} = ${k}`, `${k} \\times ${a} = ${a * k}`] }; },
  ] },
  { words: /algebraic expression|factori[sz]|\bfactors?\b|වීජීය ප්‍රකාශන/i, makers: [
    (r) => { const a = int(r, 2, 6), b = int(r, 1, 9), c = int(r, 2, 5); return { en: `Expand and simplify $${a}(x + ${b}) + ${c}x$.`, si: `ප්‍රසාරණය කර සුළු කරන්න: $${a}(x + ${b}) + ${c}x$`, v: `${a + c}x+${a * b}`, tex: `${a + c}x + ${a * b}`, mode: 'expression', wrong: [`${a + c}x + ${b}`, `${a * c}x + ${a * b + 1}`, `${a}x + ${a * b + c}`, `${a + c + a * b}x`], steps: [`${a}x + ${a * b} + ${c}x`, `= ${a + c}x + ${a * b}`] }; },
    (r) => { const a = int(r, 2, 5), b = int(r, 2, 9), x = int(r, 2, 6); return { en: `Find the value of $${a}x^2 - ${b}$ when $x = ${x}$.`, si: `$x = ${x}$ වන විට $${a}x^2 - ${b}$ හි අගය සොයන්න.`, v: a * x * x - b, wrong: [(a * x) ** 2 - b, 2 * a * x - b === a * x * x - b ? a * x * x + b + 1 : 2 * a * x - b, a * x * x + b, a * (x * x - b)], steps: [`${a} \\times ${x * x} - ${b}`, `= ${a * x * x - b}`] }; },
    (r) => { const g = int(r, 2, 6), [m, n] = pick(r, [[2, 3], [3, 4], [2, 5], [3, 5], [4, 5]]); return { en: `Factorise $${g * m}x + ${g * n}y$ as far as possible.`, si: `$${g * m}x + ${g * n}y$ සම්පූර්ණයෙන් සාධකවලට වෙන් කරන්න.`, v: `${g}(${m}x + ${n}y)`, tex: `${g}(${m}x + ${n}y)`, mode: 'text', wrong: [`${g}(${m}x + ${g * n}y)`, `${g}(${g * m}x + ${n}y)`, `${g * m}(x + ${n}y)`, `${g * n}(${m}x + y)`], steps: [`${g} \\times ${m}x + ${g} \\times ${n}y`, `= ${g}(${m}x + ${n}y)`] }; },
  ] },
  { words: /liquid|capacity|\bvolumes?\b|ද්‍රව|පරිමා|ධාරිතා/i, makers: [
    (r) => { const a = 10 * int(r, 2, 6), b = 10 * int(r, 2, 5), c = 10 * int(r, 1, 4); const v = (a * b * c) / 1000; return { en: `A tank is ${a} cm long, ${b} cm wide and ${c} cm high. How many litres of water fill it?`, si: `ටැංකියක දිග ${a} cm, පළල ${b} cm සහ උස ${c} cm වේ. එය පිරවීමට ජලය ලීටර කීයක් අවශ්‍ය ද?`, v, unit: 'l', wrong: [a * b * c, v * 10, a + b + c === v ? v + 1 : a + b + c, v / 10], steps: [`${a} \\times ${b} \\times ${c} = ${a * b * c}`, `${a * b * c} \\div 1000 = ${show(v)}`] }; },
    (r) => { const l = int(r, 1, 4), m = pick(r, [250, 400, 500, 750]), k = pick(r, [2, 3, 5]); const v = (l * 1000 + m) * k; return { en: `One bottle holds ${l} l ${m} ml. How many millilitres do ${k} bottles hold?`, si: `එක් බෝතලයක ${l} l ${m} ml අඩංගු වේ. බෝතල් ${k}ක මිලිලීටර කීයක් තිබේ ද?`, v, unit: 'ml', wrong: [(l * 100 + m) * k, l * 1000 + m, v + 1000, l * k + m * k], steps: [`${l} \\times 1000 + ${m} = ${l * 1000 + m}`, `${l * 1000 + m} \\times ${k} = ${v}`] }; },
  ] },
  { words: /\bareas?\b|perimeter|වර්ගඵල|පරිමිති/i, makers: [
    (r) => { const b = 2 * int(r, 2, 10), h = int(r, 3, 15); return { en: `A triangle has a base of ${b} cm and a height of ${h} cm. Find its area in cm².`, si: `ත්‍රිකෝණයක ආධාරකය ${b} cm ද උස ${h} cm ද වේ. එහි වර්ගඵලය cm² වලින් සොයන්න.`, v: (b * h) / 2, unit: 'cm^2', wrong: [b * h, b + h === (b * h) / 2 ? b + h + 1 : b + h, 2 * (b + h) === (b * h) / 2 ? b * h + 2 : 2 * (b + h), (b * h) / 2 + b], steps: [`\\frac{1}{2} \\times ${b} \\times ${h}`, `= ${(b * h) / 2}`] }; },
    (r) => { const w = int(r, 3, 12), l = w + int(r, 2, 9); return { en: `A rectangle is ${l} cm long and ${w} cm wide. Find its perimeter in cm.`, si: `සෘජුකෝණාස්‍රයක දිග ${l} cm සහ පළල ${w} cm වේ. එහි පරිමිතිය cm වලින් සොයන්න.`, v: 2 * (l + w), unit: 'cm', wrong: [l * w === 2 * (l + w) ? l * w + 1 : l * w, l + w, 2 * l + w, l + 2 * w], steps: [`2 \\times (${l} + ${w})`, `= ${2 * (l + w)}`] }; },
  ] },
  { words: /probab|\bchance\b|සම්භාවිතා/i, makers: [
    (r) => { const a = int(r, 2, 7), b = int(r, 2, 7) + 1; return { en: `A bag has ${a} red balls and ${b} blue balls. One ball is taken without looking. What is the probability that it is red?`, si: `මල්ලක රතු බෝල ${a}ක් සහ නිල් බෝල ${b}ක් ඇත. අහඹු ලෙස බෝලයක් ගනු ලැබේ. එය රතු එකක් වීමේ සම්භාවිතාව කීය ද?`, v: `${a}/${a + b}`, tex: frac(a, a + b), wrong: [frac(b, a + b), frac(a, a + b + 1), frac(1, a + b + 2), frac(a, a + b + 3)], steps: [`${a} + ${b} = ${a + b}`, `\\frac{${a}}{${a + b}}`] }; },
  ] },
  { words: /\bsets?\b|කුලක/i, makers: [
    (r) => { const both = int(r, 2, 6), a = both + int(r, 3, 9), b = both + int(r, 2, 8); return { en: `$n(A) = ${a}$, $n(B) = ${b}$ and $n(A \\cap B) = ${both}$. Find $n(A \\cup B)$.`, si: `$n(A) = ${a}$, $n(B) = ${b}$ සහ $n(A \\cap B) = ${both}$ වේ. $n(A \\cup B)$ සොයන්න.`, v: a + b - both, wrong: [a + b, a + b + both, a + b - 2 * both, both], steps: [`${a} + ${b} - ${both}`, `= ${a + b - both}`] }; },
  ] },
  { words: /interest|පොලී|පොලිය/i, makers: [
    (r) => { const p = 1000 * int(r, 2, 20), i = pick(r, [5, 8, 10, 12]), t = int(r, 2, 5); const v = (p * i * t) / 100; return { en: `Rs. ${p} is lent at ${i}% simple interest a year. How much interest is there after ${t} years?`, si: `රු. ${p}ක් වාර්ෂික ${i}% සුළු පොලියට ණයට දෙනු ලැබේ. වසර ${t}කට පසු පොලිය කීය ද?`, v, unit: 'Rs.', wrong: [v / t, p + v, v + 100, v * 2], steps: [`\\frac{${i}}{100} \\times ${p} = ${(p * i) / 100}`, `${(p * i) / 100} \\times ${t} = ${v}`] }; },
  ] },
  { si: true, words: /^(?!.*සමගාමී).*සමීකරණ/, makers: [
    (r) => { const a = int(r, 2, 9), b = int(r, 1, 12), x = int(r, 2, 12); return { en: `Solve $${a}x + ${b} = ${a * x + b}$.`, si: `විසඳන්න: $${a}x + ${b} = ${a * x + b}$`, v: x, tex: `x = ${x}`, wrong: [`x = ${x + 1}`, `x = ${x - 1}`, `x = ${a * x}`, `x = ${a * x + 2 * b}`], steps: [`${a}x = ${a * x}`, `x = ${x}`] }; },
    (r) => { const a = int(r, 2, 6), b = int(r, 1, 8), x = int(r, 2, 9); return { en: `Solve $${a}(x - ${b}) = ${a * (x - b)}$.`, si: `විසඳන්න: $${a}(x - ${b}) = ${a * (x - b)}$`, v: x, tex: `x = ${x}`, wrong: [`x = ${x + b}`, `x = ${x - b === x ? x + 3 : x - b}`, `x = ${x + 1 === x + b ? x + 2 : x + 1}`, `x = ${a * x}`], steps: [`x - ${b} = ${x - b}`, `x = ${x}`] }; },
  ] },
  { si: true, words: /දත්ත|සංඛ්‍යාන|මධ්‍යන්‍ය|නිරූප්‍ය/, makers: [
    (r) => { const m = int(r, 8, 30), d = [int(r, 1, 3), int(r, 4, 6)]; const list = shuffled(r, [m - d[0], m + d[0], m - d[1], m + d[1], m]); return { en: `Find the mean of ${list.join(', ')}.`, si: `${list.join(', ')} යන දත්තවල මධ්‍යන්‍යය සොයන්න.`, v: m, wrong: [5 * m, m + 1, m - 2, m + d[1]], steps: [`\\frac{${list.join(' + ')}}{5}`, `= \\frac{${5 * m}}{5} = ${m}`] }; },
  ] },
];
const chapterOf = (title: string) => { const si = /[\u0D80-\u0DFF]/.test(title); return CHAPTERS.find((c) => (!c.si || si) && c.words.test(title.normalize('NFC'))); };
/** Can the app write sums for a chapter with this name? */
export const hasSums = (title: string) => !!chapterOf(title);
export const sumKinds = (title: string) => chapterOf(title)?.makers.length ?? 0;

export function makeSum(title: string, seed: number, kind: number, lang: string): Sum | null {
  const c = chapterOf(title);
  if (!c) return null;
  const r = seeded(seed);
  r();
  const raw = c.makers[kind % c.makers.length](r);
  const answer = raw.tex ?? show(raw.v);
  // Two wrong answers can fall together, so a few near ones wait behind them.
  const v = raw.v;
  const near = typeof v === 'number' && !raw.tex ? [v + 1, v + 2, v + 5, v + 10].map(show) : [];
  const wrong = [...new Set([...raw.wrong.map(show), ...near])].filter((w) => w !== answer).slice(0, 4);
  return { ask: lang === 'si' ? raw.si : raw.en, answer, unit: raw.unit ?? '', check: { mode: raw.mode ?? 'value', statement: '', answer: show(raw.v) }, wrong, steps: raw.steps };
}
/** With its unit, ready to show. */
export const answerOf = (s: Pick<Sum, 'answer' | 'unit'>) => (s.unit === 'Rs.' ? `Rs. $${s.answer}$` : s.unit === '%' ? `$${s.answer}\\%$` : s.unit === '°' ? `$${s.answer}^\\circ$` : s.unit === 'cm^2' ? `$${s.answer}$ cm²` : `$${s.answer}$${s.unit ? ` ${s.unit}` : ''}`);
export const linesOfSum = (s: Sum) => s.steps.map((x) => `$${x}$`);
/** The sum as a question with choices. */
export function sumQuestion(title: string, seed: number, kind: number, lang: string, id: string, choices = 4): QuizQuestion | null {
  const s = makeSum(title, seed, kind, lang);
  if (!s || s.wrong.length < 3) return null;
  const r = seeded(seed + 1);
  const texts = shuffled(r, [s.answer, ...s.wrong.slice(0, choices - 1)]);
  const lines = linesOfSum(s);
  return { id, kind: 'single', topic: 'other', prompt: s.ask, options: texts.map((x, i) => ({ id: String(i), text: answerOf({ ...s, answer: x }) })), correct: [String(texts.indexOf(s.answer))], explanation: lines.join('\n'), hints: [lines[0], lines[0], lines[1] ?? lines[0], lines.at(-1)!], points: 1 };
}
