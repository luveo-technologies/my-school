/** A small exact algebra kit: fractions, polynomials and algebraic fractions. */
import { type RawNode } from './parse.ts';

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
export const lcm = (a: number, b: number) => Math.abs(a * b) / (gcd(a, b) || 1);

export interface Frac {
  n: number;
  d: number;
}
export function frac(n: number, d = 1): Frac {
  if (!Number.isInteger(n) || !Number.isInteger(d)) {
    const scale = 10 ** Math.min(6, Math.max(decimals(n), decimals(d)));
    return frac(Math.round(n * scale), Math.round(d * scale));
  }
  const g = gcd(n, d) || 1;
  const sign = d < 0 ? -1 : 1;
  return { n: (sign * n) / g, d: (sign * d) / g };
}
const decimals = (x: number) => (String(x).split('.')[1] ?? '').length;
const fAdd = (a: Frac, b: Frac) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
const fMul = (a: Frac, b: Frac) => frac(a.n * b.n, a.d * b.d);

/** Finds a small fraction for a decimal, so 0.8333… is shown as 5/6. */
export function nearestFraction(x: number, maxDen = 200): Frac | null {
  if (!Number.isFinite(x)) return null;
  for (let d = 1; d <= maxDen; d++) {
    const n = Math.round(x * d);
    if (Math.abs(x - n / d) < 1e-9 * Math.max(1, Math.abs(x))) return frac(n, d);
  }
  return null;
}
export function showNumber(x: number): string {
  const f = nearestFraction(x);
  if (!f) return String(Math.round(x * 1000) / 1000);
  return f.d === 1 ? String(f.n) : `${f.n}/${f.d}`;
}
export function numberTex(x: number): string {
  const f = nearestFraction(x);
  if (!f) return String(Math.round(x * 1000) / 1000);
  return f.d === 1 ? String(f.n) : `${f.n < 0 ? '-' : ''}\\frac{${Math.abs(f.n)}}{${f.d}}`;
}

/** Keys look like "x^2*y"; the empty key is the constant term. */
export type Poly = Map<string, Frac>;
type Powers = Record<string, number>;
const toPowers = (key: string): Powers =>
  Object.fromEntries(key ? key.split('*').map((p) => [p[0], Number(p.slice(2) || 1)]) : []);
const toKey = (p: Powers) =>
  Object.entries(p)
    .filter(([, e]) => e > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([v, e]) => (e === 1 ? v : `${v}^${e}`))
    .join('*');

const constant = (f: Frac): Poly => (f.n === 0 ? new Map() : new Map([['', f]]));
function pAdd(a: Poly, b: Poly, sign = 1): Poly {
  const out = new Map(a);
  for (const [k, v] of b) {
    const sum = fAdd(out.get(k) ?? frac(0), fMul(v, frac(sign)));
    if (sum.n === 0) out.delete(k);
    else out.set(k, sum);
  }
  return out;
}
function pMul(a: Poly, b: Poly): Poly {
  let out: Poly = new Map();
  for (const [ka, va] of a)
    for (const [kb, vb] of b) {
      const powers = toPowers(ka);
      for (const [v, e] of Object.entries(toPowers(kb))) powers[v] = (powers[v] ?? 0) + e;
      out = pAdd(out, new Map([[toKey(powers), fMul(va, vb)]]));
    }
  return out;
}

export interface Rational {
  n: Poly;
  d: Poly;
}
const ONE: Poly = constant(frac(1));

/** Exact value of an expression, or null when it is outside Grade 9 algebra. */
export function toRational(node: RawNode): Rational | null {
  if (node.type === 'ParenthesisNode') return toRational(node.content!);
  if (node.type === 'ConstantNode') return { n: constant(frac(Number(node.value))), d: ONE };
  if (node.type === 'SymbolNode') return node.name === 'pi' ? null : { n: new Map([[node.name!, frac(1)]]), d: ONE };
  if (node.type !== 'OperatorNode' || !node.args) return null;
  const args = node.args.map(toRational);
  if (args.some((a) => !a)) return null;
  const [a, b] = args as Rational[];
  if (args.length === 1) return node.op === '-' ? { n: pMul(a.n, constant(frac(-1))), d: a.d } : a;
  if (node.op === '+' || node.op === '-')
    return reduce({ n: pAdd(pMul(a.n, b.d), pMul(b.n, a.d), node.op === '-' ? -1 : 1), d: pMul(a.d, b.d) });
  if (node.op === '*') return reduce({ n: pMul(a.n, b.n), d: pMul(a.d, b.d) });
  if (node.op === '/') return b.n.size ? reduce({ n: pMul(a.n, b.d), d: pMul(a.d, b.n) }) : null;
  if (node.op === '^') {
    const power = b.n.get('');
    if (b.n.size > 1 || !power || power.d !== 1 || power.n < 0 || power.n > 6) return null;
    let out: Rational = { n: ONE, d: ONE };
    for (let i = 0; i < power.n; i++) out = { n: pMul(out.n, a.n), d: pMul(out.d, a.d) };
    return out;
  }
  return null;
}

const varsIn = (p: Poly) => new Set([...p.keys()].flatMap((k) => Object.keys(toPowers(k))));
const degree = (p: Poly, v: string) => Math.max(0, ...[...p.keys()].map((k) => toPowers(k)[v] ?? 0));

function divide(a: Poly, b: Poly, v: string): { q: Poly; r: Poly } {
  let q: Poly = new Map();
  let r = a;
  const db = degree(b, v);
  const lead = b.get(toKey({ [v]: db }))!;
  while (r.size && degree(r, v) >= db) {
    const dr = degree(r, v);
    const top = r.get(toKey({ [v]: dr }))!;
    const term: Poly = new Map([[toKey({ [v]: dr - db }), fMul(top, frac(lead.d, lead.n))]]);
    q = pAdd(q, term);
    r = pAdd(r, pMul(term, b), -1);
  }
  return { q, r };
}

function reduce(x: Rational): Rational {
  let { n, d } = x;
  if (!n.size) return { n, d: ONE };
  const vars = new Set([...varsIn(n), ...varsIn(d)]);
  if (vars.size === 1) {
    const [v] = vars;
    let a = n;
    let b = d;
    while (b.size && degree(b, v) > 0) [a, b] = [b, divide(a, b, v).r];
    if (!b.size && degree(a, v) > 0) {
      n = divide(n, a, v).q;
      d = divide(d, a, v).q;
    }
  } else {
    for (const v of vars) {
      const low = Math.min(...[...n.keys(), ...d.keys()].map((k) => toPowers(k)[v] ?? 0));
      if (low > 0) {
        const cut = (p: Poly): Poly =>
          new Map([...p].map(([k, f]) => [toKey({ ...toPowers(k), [v]: toPowers(k)[v] - low }), f]));
        n = cut(n);
        d = cut(d);
      }
    }
  }
  // Clear fractions inside, then divide by the common whole number.
  const dens = [...n.values(), ...d.values()].reduce((m, f) => lcm(m, f.d), 1);
  const nums = [...n.values(), ...d.values()].reduce((g, f) => gcd(g, (f.n * dens) / f.d), 0) || 1;
  const first = sortedKeys(d)[0] ?? '';
  const sign = (d.get(first)?.n ?? 1) < 0 ? -1 : 1;
  const scale = constant(frac(sign * dens, nums));
  return { n: pMul(n, scale), d: pMul(d, scale) };
}

function sortedKeys(p: Poly): string[] {
  const total = (k: string) => Object.values(toPowers(k)).reduce((a, b) => a + b, 0);
  return [...p.keys()].sort((a, b) => total(b) - total(a) || a.localeCompare(b));
}

function polyText(p: Poly, tex: boolean): string {
  if (!p.size) return '0';
  return sortedKeys(p)
    .map((k, i) => {
      const f = p.get(k)!;
      const size = Math.abs(f.n);
      const sign = f.n < 0 ? (i ? ' - ' : '-') : i ? ' + ' : '';
      const letters = tex ? k.replace(/\*/g, '') : k.replace(/\*/g, '');
      const number = f.d === 1 ? (size === 1 && k ? '' : String(size)) : tex ? `\\frac{${size}}{${f.d}}` : `(${size}/${f.d})`;
      return `${sign}${number}${letters}`;
    })
    .join('');
}

export function rationalText(r: Rational): string {
  const top = polyText(r.n, false);
  const bottom = polyText(r.d, false);
  if (bottom === '1') return top;
  const wrap = (s: string) => (/[ ]/.test(s) ? `(${s})` : s);
  const single = /^[a-z0-9]$|^\d+$/.test(bottom) ? bottom : `(${bottom})`;
  return `${wrap(top)}/${single}`;
}
export function rationalTex(r: Rational): string {
  const bottom = polyText(r.d, true);
  return bottom === '1' ? polyText(r.n, true) : `\\frac{${polyText(r.n, true)}}{${bottom}}`;
}
export const sameRational = (a: Rational, b: Rational) => !pAdd(pMul(a.n, b.d), pMul(b.n, a.d), -1).size;
