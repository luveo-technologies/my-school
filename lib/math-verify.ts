/**
 * Checks maths without any AI. The parser is mathjs; the checks are our own.
 * Every solution the app shows goes through here and gets a badge.
 */
import type { MathNode } from 'mathjs/number';
import type { AnswerMode, Verification } from '@/types';
import { rationalTex, rationalText, sameRational, showNumber, toRational } from './math/algebra.ts';
import { evaluate, parseExpression, parseStatement, raw, variablesOf, type Relation, type Scope, type Statement } from './math/parse.ts';

const SAMPLES = [1.7, -2.3, 3.1, 5.9, -0.7, 7.3, 0.4];
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));

/** Same value for every number we try. Null means "could not decide". */
export function equivalent(a: MathNode, b: MathNode): boolean | null {
  const ra = toRational(raw(a));
  const rb = toRational(raw(b));
  if (ra && rb) return sameRational(ra, rb);
  const vars = variablesOf(a, b);
  let tested = 0;
  for (let i = 0; i < SAMPLES.length; i++) {
    const scope: Scope = Object.fromEntries(vars.map((v, j) => [v, Math.abs(SAMPLES[(i + j * 3) % SAMPLES.length]) + j]));
    const x = evaluate(a, scope);
    const y = evaluate(b, scope);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (!close(x, y)) return false;
    tested++;
  }
  return tested >= 2 ? true : null;
}

export type SolutionSet =
  | { kind: 'values'; variable: string; values: number[] }
  | { kind: 'ray'; variable: string; bound: number; op: Exclude<Relation, '='> }
  | { kind: 'all' | 'none'; variable: string };

/** Straight line or quadratic through sample points; null when it is neither. */
function fitQuadratic(f: (x: number) => number): { a: number; b: number; c: number } | null {
  const [y0, y1, y2] = [f(0.5), f(1.5), f(2.5)];
  if (![y0, y1, y2].every(Number.isFinite)) return null;
  const a = (y2 - 2 * y1 + y0) / 2;
  const b = y1 - y0 - 2 * a;
  const c = y0 - 0.25 * a - 0.5 * b;
  const ok = [-3.7, 6.2, 11.9].every((x) => {
    const y = f(x);
    return Number.isFinite(y) && Math.abs(a * x * x + b * x + c - y) <= 1e-6 * Math.max(1, Math.abs(y));
  });
  const tidy = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
  return ok ? { a: tidy(a), b: tidy(b), c: tidy(c) } : null;
}

function scanRoots(f: (x: number) => number): number[] {
  const roots: number[] = [];
  let previous = f(-60.013);
  for (let x = -59.763; x <= 60; x += 0.25) {
    const y = f(x);
    if (Number.isFinite(y) && Number.isFinite(previous) && previous * y < 0) {
      let lo = x - 0.25;
      let hi = x;
      for (let i = 0; i < 80; i++) {
        const mid = (lo + hi) / 2;
        if (f(lo) * f(mid) <= 0) hi = mid;
        else lo = mid;
      }
      if (Math.abs(f(lo)) < 1e-6) roots.push(lo);
    }
    previous = y;
  }
  return roots;
}

export function solve(s: Statement): SolutionSet | null {
  if (!s.right || !s.op) return null;
  const vars = variablesOf(s.left, s.right);
  if (vars.length !== 1) return null;
  const variable = vars[0];
  const f = (x: number) => evaluate(s.left, { [variable]: x }) - evaluate(s.right!, { [variable]: x });
  const fit = fitQuadratic(f);
  if (s.op !== '=') {
    if (!fit || fit.a !== 0) return null;
    if (fit.b === 0) {
      const holds = compare(fit.c, 0, s.op);
      return { kind: holds ? 'all' : 'none', variable };
    }
    const flip: Record<string, Exclude<Relation, '='>> = { '<': '>', '>': '<', '<=': '>=', '>=': '<=' };
    return { kind: 'ray', variable, bound: -fit.c / fit.b, op: fit.b < 0 ? flip[s.op] : s.op };
  }
  if (!fit) {
    const values = scanRoots(f);
    return values.length ? { kind: 'values', variable, values } : null;
  }
  if (fit.a === 0 && fit.b === 0) return { kind: fit.c === 0 ? 'all' : 'none', variable };
  if (fit.a === 0) return { kind: 'values', variable, values: [-fit.c / fit.b] };
  const disc = fit.b ** 2 - 4 * fit.a * fit.c;
  if (disc < -1e-9) return { kind: 'none', variable };
  const root = Math.sqrt(Math.max(0, disc));
  const values = [(-fit.b - root) / (2 * fit.a), (-fit.b + root) / (2 * fit.a)].sort((p, q) => p - q);
  return { kind: 'values', variable, values: close(values[0], values[1]) ? [values[0]] : values };
}

function compare(a: number, b: number, op: Relation): boolean {
  if (op === '=') return close(a, b);
  if (op === '<') return a < b && !close(a, b);
  if (op === '>') return a > b && !close(a, b);
  return op === '<=' ? a < b || close(a, b) : a > b || close(a, b);
}

export function sameSolutions(a: SolutionSet, b: SolutionSet): boolean {
  if (a.kind !== b.kind || a.variable !== b.variable) return false;
  if (a.kind === 'values' && b.kind === 'values')
    return a.values.length === b.values.length && a.values.every((v, i) => close(v, b.values[i]));
  if (a.kind === 'ray' && b.kind === 'ray') return a.op === b.op && close(a.bound, b.bound);
  return true;
}

export function showSolutions(s: SolutionSet): string {
  if (s.kind === 'values') return s.values.map((v) => `${s.variable} = ${showNumber(v)}`).join(' or ');
  if (s.kind === 'ray') return `${s.variable} ${s.op.replace('<=', '≤').replace('>=', '≥')} ${showNumber(s.bound)}`;
  return s.kind === 'all' ? `every value of ${s.variable} works` : 'no value works';
}

/** Two straight-line equations in two letters. */
export function solvePair(first: Statement, second: Statement): Scope | null {
  if (!first.right || !second.right) return null;
  const vars = variablesOf(first.left, first.right, second.left, second.right);
  if (vars.length !== 2) return null;
  const [p, q] = vars;
  const line = (s: Statement) => {
    const f = (x: number, y: number) =>
      evaluate(s.left, { [p]: x, [q]: y }) - evaluate(s.right!, { [p]: x, [q]: y });
    const c = f(0, 0);
    const a = f(1, 0) - c;
    const b = f(0, 1) - c;
    return Math.abs(f(2.5, -3.5) - (2.5 * a - 3.5 * b + c)) < 1e-6 ? { a, b, c } : null;
  };
  const l1 = line(first);
  const l2 = line(second);
  if (!l1 || !l2) return null;
  const det = l1.a * l2.b - l2.a * l1.b;
  if (Math.abs(det) < 1e-9) return null;
  return { [p]: (l1.b * l2.c - l2.b * l1.c) / det, [q]: (l2.a * l1.c - l1.a * l2.c) / det };
}

/** Pulls every readable equation, inequality or expression out of a sentence. */
export function findStatements(text: string): Statement[] {
  const found: Statement[] = [];
  const inline = [...text.matchAll(/\$([^$]+)\$/g)].map((m) => m[1]);
  const pieces = inline.length ? inline : text.split(/\n|;|,(?!\d{3})|\band\b|\.(?=\s|$)|\?/i);
  for (const piece of pieces) {
    const cleaned = piece
      .replace(/^[^:]*:\s*/, '')
      .replace(/\b(solve|simplify|expand|factorise|factorize|find|evaluate|work out|calculate|the|equations?|expression|for|value|of|if|when|given|that|then|inequality|simultaneous|following|pair)\b/gi, ' ')
      .trim();
    if (!cleaned || /[a-z]{3,}/i.test(cleaned.replace(/sqrt|frac|times|cdot|leq?|geq?|div/g, ''))) continue;
    // "Solve it for x" leaves "it x", which is English and not i times t times x.
    if (/\b(is|it|to|in|by|on|at|as|my|we|an|he|no|so|or|be|me|us|do|has|her|his)\b/i.test(cleaned)) continue;
    const statement = parseStatement(cleaned);
    if (statement && (statement.kind !== 'expression' || variablesOf(statement.left).length || /[+*/^-]/.test(cleaned)))
      found.push(statement);
  }
  return found;
}

export interface Checked {
  correct: boolean;
  expected: string;
  got: string;
}

/** Takes "x = 4", "4", "Rs. 450" or "12 cm" and keeps the number part. */
export function readAnswer(input: string): string {
  return input
    .replace(/\b(rs|lkr)\.?\s*/gi, '')
    .replace(/(\d)\s*(cm|km|kg|ml|years?|marks?|rupees|students?|hours?|minutes?|mins?|litres?|metres?|m|g|l|h)\b\.?\s*[²³]?$/i, '$1')
    .replace(/%\s*$/, '')
    .trim();
}

export function checkAnswer(input: string, mode: AnswerMode, statement: string, answer: string): Checked | null {
  const got = readAnswer(input);
  if (!got) return null;
  if (mode === 'pair') {
    const read = (text: string) => {
      const values: Scope = {};
      for (const m of text.matchAll(/([a-z])\s*=\s*(-?[\d./]+)/gi)) {
        const node = parseExpression(m[2]);
        if (node) values[m[1].toLowerCase()] = evaluate(node);
      }
      return values;
    };
    const want = read(answer);
    const have = read(got.replace(/−/g, '-'));
    const keys = Object.keys(want);
    if (!keys.every((k) => k in have)) return null;
    return { correct: keys.every((k) => close(want[k], have[k])), expected: answer, got };
  }
  if (mode === 'inequality') {
    const want = parseStatement(answer);
    const have = parseStatement(got);
    if (!want || !have || have.kind !== 'inequality') return null;
    const a = solve(want);
    const b = solve(have);
    return a && b ? { correct: sameSolutions(a, b), expected: answer, got } : null;
  }
  if (mode === 'text') return { correct: got.trim().toLowerCase() === answer.trim().toLowerCase(), expected: answer, got };
  const right = got.includes('=') ? got.slice(got.lastIndexOf('=') + 1) : got;
  const have = parseExpression(right);
  const want = parseExpression(answer);
  if (!have || !want) return null;
  if (mode === 'expression') {
    const same = equivalent(have, want);
    if (same === null) return null;
    // Repeating the question back is equal in value but is not an answer.
    const untouched = parseExpression(right)?.toString() === parseExpression(statement)?.toString();
    return { correct: same && !untouched, expected: answer, got };
  }
  const x = evaluate(have);
  const y = evaluate(want);
  if (!Number.isFinite(x)) return null;
  // Rounded answers are accepted when they round from the true value.
  const places = (right.split('.')[1] ?? '').replace(/\D/g, '').length;
  const rounded = places > 0 && Math.abs(x - y) <= 0.5 * 10 ** -places + 1e-9;
  return { correct: close(x, y) || rounded, expected: answer, got };
}

const ASKS = /\b(solve|simplif\w*|factori[sz]\w*|expand|evaluate|calculate|work (it )?out|multiply out|reduce|cancel|(one|a single|single) fraction|values? of [a-z]|find [a-z])\b/i;
const ASKS_ELSE = /\b(how many|gradient|coefficient|subject|which|first step|next step|when|terms?|mean|median|mode|range|steeper|intercept|cross(es)?|why|true|false)\b/i;
/** True when the question wants what this file works out: a solution, or a simpler form. "How many terms has 3x + 2?" does not. */
function wantsAResult(question: string): boolean {
  const words = question.replace(/\$[^$]*\$/g, ' ');
  return !/[a-z]{3,}/i.test(words) || (ASKS.test(words) && !ASKS_ELSE.test(words));
}

/** Independent check of an answer someone (or some model) claims is right. */
export function verifyAnswer(question: string, claimed: string): Verification {
  const unchecked = (detail: string): Verification => ({ status: 'unchecked', detail });
  const statements = findStatements(question);
  if (!claimed.trim()) return unchecked('There is no final answer to check.');
  if (!statements.length) return unchecked('The app could not read an equation in this question, so nothing was checked.');
  if (!wantsAResult(question)) return unchecked('This question asks for something the app cannot work out alone.');
  const equations = statements.filter((s) => s.kind === 'equation');
  const result = (ok: boolean, computed: string): Verification => ({
    status: ok ? 'verified' : 'check',
    claimed,
    computed,
    detail: ok ? 'The app worked this out on its own and got the same answer.' : 'The app got a different answer. Look at both before you trust it.',
  });

  if (equations.length === 2) {
    const pair = solvePair(equations[0], equations[1]);
    if (pair) {
      const computed = Object.entries(pair).map(([k, v]) => `${k} = ${showNumber(v)}`).join(', ');
      const checked = checkAnswer(claimed.replace(/\$/g, ''), 'pair', question, computed);
      return checked ? result(checked.correct, computed) : unchecked('The final answer could not be read.');
    }
  }
  const main = statements[0];
  if (main.kind === 'expression') {
    if (variablesOf(main.left).length === 0) {
      const value = evaluate(main.left);
      const checked = checkAnswer(claimed, 'value', '', String(value));
      return checked ? result(checked.correct, showNumber(value)) : unchecked('The final answer could not be read.');
    }
    const exact = toRational(raw(main.left));
    if (!exact) return unchecked('This expression is outside what the app can check.');
    const checked = checkAnswer(claimed, 'expression', '', rationalText(exact));
    return checked ? result(checked.correct, rationalText(exact)) : unchecked('The final answer could not be read.');
  }
  const solved = solve(main);
  if (!solved) return unchecked('This one has more than one unknown, so the app did not check it.');
  if (main.kind === 'inequality') {
    const checked = checkAnswer(claimed, 'inequality', '', showSolutions(solved));
    return checked ? result(checked.correct, showSolutions(solved)) : unchecked('The final answer could not be read.');
  }
  if (solved.kind !== 'values') return result(false, showSolutions(solved));
  const values = claimed.split(/\bor\b|,/i).map((part) => checkAnswerValue(part)).filter((v) => v !== null);
  if (!values.length) return unchecked('The final answer could not be read.');
  const ok = values.length === solved.values.length && solved.values.every((v) => values.some((c) => close(c, v) || Math.abs(c - v) < 0.0051 && !Number.isInteger(c)));
  return result(ok, showSolutions(solved));
}
function checkAnswerValue(text: string): number | null {
  const cleaned = readAnswer(text.replace(/\$/g, ''));
  const node = parseExpression(cleaned.slice(cleaned.lastIndexOf('=') + 1));
  const value = node ? evaluate(node) : NaN;
  return Number.isFinite(value) ? value : null;
}

/** Both sides of an equation once the answer is put back in. */
export function substituteBack(statement: string, answer: string): { left: number; right: number; equation: string; equal: boolean }[] {
  const scope: Scope = {};
  for (const m of answer.replace(/−/g, '-').matchAll(/([a-z])\s*=\s*(-?[\d./]+)/gi)) {
    const node = parseExpression(m[2]);
    if (node) scope[m[1]] = evaluate(node);
  }
  return statement
    .split(/;|\n/)
    .map(parseStatement)
    .filter((s): s is Statement => s?.kind === 'equation')
    .map((s) => {
      const only = variablesOf(s.left, s.right);
      if (!Object.keys(scope).length && only.length === 1) {
        const v = checkAnswerValue(answer);
        if (v !== null) scope[only[0]] = v;
      }
      const left = evaluate(s.left, scope);
      const right = evaluate(s.right!, scope);
      return { left, right, equation: s.source, equal: close(left, right) };
    })
    .filter((r) => Number.isFinite(r.left) && Number.isFinite(r.right));
}

export function simplifyTex(input: string): string | null {
  const node = parseExpression(input);
  const r = node && toRational(raw(node));
  return r ? rationalTex(r) : null;
}
