/** Finds the first wrong line in a student's working, with no AI involved. */
import type { DoctorStep, ErrorType } from '@/types';
import { equivalent, findStatements, sameSolutions, showSolutions, solve, solvePair, type SolutionSet } from '../math-verify.ts';
import { lcm, numberTex, rationalTex, rationalText, showNumber, toRational } from './algebra.ts';
import { evaluate, parseStatement, raw, variablesOf, type RawNode, type Scope, type Statement } from './parse.ts';

export interface Diagnosis {
  steps: DoctorStep[];
  firstErrorStep: number | null;
  errorType: ErrorType;
  explanation: string;
  explanationSi: string;
  fix: string;
  finished: boolean;
  /** A tiny example with numbers that proves this exact slip wrong. */
  quickTest?: string;
}

type Slip =
  | 'sign-move' | 'coefficient' | 'not-every-term' | 'bracket' | 'bracket-sign' | 'square'
  | 'add-across' | 'tops-not-scaled' | 'minus-spreads' | 'cancel-term' | 'flip' | 'arithmetic' | 'pair' | 'unknown';

const QUICK_TESTS: Partial<Record<Slip, string>> = {
  'sign-move': 'Quick test: in $x + 3 = 5$, $x$ is 2, and that is $5 - 3$, not $5 + 3$.',
  coefficient: 'Quick test: if $2x = 10$, then $x = 5$, because two fives make ten.',
  'not-every-term': 'Quick test: double $1 + 2 = 3$ and you get $2 + 4 = 6$, so every number changes.',
  bracket: 'Quick test: $3(4 + 1)$ is 15, but $3 \\times 4 + 1$ is only 13.',
  'bracket-sign': 'Quick test: $10 - (4 - 1)$ is 7, the same as $10 - 4 + 1$.',
  square: 'Quick test: $(2 + 3)^2$ is 25, but $2^2 + 3^2$ is only 13.',
  'add-across': 'Quick test: $\\frac{1}{2} + \\frac{1}{2}$ is 1, not $\\frac{2}{4}$.',
  'tops-not-scaled': 'Quick test: $\\frac{1}{2}$ is the same as $\\frac{3}{6}$, not $\\frac{1}{6}$.',
  'minus-spreads': 'Quick test: $5 - (3 + 1)$ is 1, the same as $5 - 3 - 1$.',
  'cancel-term': 'Quick test: $\\frac{2 + 4}{2}$ is 3, but cancelling the 2s would leave 4.',
};

const SLIPS: Record<Slip, { type: ErrorType; en: string; si: string }> = {
  'sign-move': {
    type: 'concept',
    en: 'A term moved across the equals sign but kept its old sign. Moving a term really means adding or subtracting it on both sides, so its sign changes.',
    si: 'පදයක් සමාන ලකුණෙන් එහා පැත්තට ගියත් එහි ලකුණ (sign) වෙනස් කර නැහැ. ඇත්තටම අපි කරන්නේ දෙපැත්තෙන්ම එම පදය අඩු කිරීම හෝ එකතු කිරීමයි. ඒ නිසා ලකුණ මාරු විය යුතුයි.',
  },
  coefficient: {
    type: 'concept',
    en: 'The number in front of the letter multiplies it. To undo multiplying, divide both sides by that number. Subtracting it does not undo it.',
    si: 'අකුරට ඉදිරියෙන් ඇති සංඛ්‍යාව (coefficient) අකුර සමඟ ගුණ වී ඇත. එය ඉවත් කරන්න දෙපැත්තම එම සංඛ්‍යාවෙන් බෙදන්න ඕන. අඩු කළාට හරි යන්නේ නැහැ.',
  },
  'not-every-term': {
    type: 'method',
    en: 'You multiplied or divided some terms but left one out. Whatever you do must be done to every term on both sides.',
    si: 'සමහර පද විතරක් ගුණ කර හෝ බෙදා ඇත, එක පදයක් අතහැරී ඇත. දෙපැත්තේම ඇති සෑම පදයකටම එකම දේ කළ යුතුයි.',
  },
  bracket: {
    type: 'concept',
    en: 'Only the first term in the bracket was multiplied. The number outside multiplies everything inside the bracket.',
    si: 'වරහන තුළ මුල් පදය විතරක් ගුණ කර ඇත. පිටත ඇති සංඛ්‍යාවෙන් වරහන තුළ ඇති සියලු පද ගුණ කළ යුතුයි.',
  },
  'bracket-sign': {
    type: 'careless',
    en: 'A minus sign was not used on every term. A minus times a minus gives a plus.',
    si: 'ඍණ ලකුණ සියලු පදවලට යොදා නැහැ. ඍණ × ඍණ = ධන කියා මතක තබා ගන්න.',
  },
  square: {
    type: 'concept',
    en: 'Squaring a bracket means multiplying it by itself, so there is a middle term too: $(a+b)^2 = a^2 + 2ab + b^2$.',
    si: 'වරහනක් වර්ග කිරීම කියන්නේ එය එයින්ම ගුණ කිරීමයි. ඒ නිසා මැද පදයක් ද තිබේ: $(a+b)^2 = a^2 + 2ab + b^2$.',
  },
  'add-across': {
    type: 'concept',
    en: 'The tops were combined and the bottoms were combined too. Fractions need the same bottom number first, and then only the tops are added or subtracted.',
    si: 'ලව (numerators) එකතු කරලා හරත් (denominators) එකතු කරලා. භාග එකතු කරන්න පුළුවන් හරය සමාන නම් විතරයි. එතකොට එකතු කරන්නේ ලව විතරයි.',
  },
  'tops-not-scaled': {
    type: 'method',
    en: 'The common denominator is there, but the tops were not changed to match. When the bottom is multiplied by a number, the top must be multiplied by the same number.',
    si: 'පොදු හරය (common denominator) හරි, නමුත් ලව ඊට ගැළපෙන්න වෙනස් කරලා නැහැ. හරය ගුණ කළ සංඛ්‍යාවෙන්ම ලවයත් ගුණ කරන්න ඕන.',
  },
  'minus-spreads': {
    type: 'careless',
    en: 'The minus sign in front of the fraction belongs to the whole top. Put the top in a bracket first, then change the sign of every term in it.',
    si: 'භාගයට ඉදිරියෙන් ඇති ඍණ ලකුණ මුළු ලවයටම අයිතියි. මුලින්ම ලවය වරහනකට දාලා, ඊට පස්සේ ඇතුළේ සියලු පදවල ලකුණ මාරු කරන්න.',
  },
  'cancel-term': {
    type: 'concept',
    en: 'You cancelled a term that is being added. You can only cancel something that multiplies the whole top and the whole bottom.',
    si: 'එකතු වෙන පදයක් කපා හැර ඇත. කපන්න පුළුවන් මුළු ලවයම සහ මුළු හරයම සමඟ ගුණ වෙන සාධකයක් (factor) විතරයි.',
  },
  flip: {
    type: 'concept',
    en: 'You multiplied or divided by a negative number, so the inequality sign has to turn around. Test it: $2 < 3$, but $-2 > -3$.',
    si: 'ඍණ සංඛ්‍යාවකින් ගුණ කළාම හෝ බෙදුවාම අසමානතා ලකුණ (inequality sign) අනිත් පැත්තට හැරෙනවා. බලන්න: $2 < 3$, නමුත් $-2 > -3$.',
  },
  arithmetic: {
    type: 'calculation',
    en: 'The idea is right, but a number was worked out wrongly on this line. Do this one calculation again slowly.',
    si: 'ක්‍රමය හරි, නමුත් මේ පේළියේ ගණනය කිරීමක් වැරදිලා. මේ එක ගණනය විතරක් ආයෙත් හෙමින් කරලා බලන්න.',
  },
  pair: {
    type: 'method',
    en: 'This line does not fit both equations. Check that you added or subtracted every term, including the number on the right.',
    si: 'මේ පේළිය සමීකරණ දෙකටම ගැළපෙන්නේ නැහැ. දකුණු පැත්තේ සංඛ්‍යාවත් ඇතුළුව සියලු පද එකතු කළාද, අඩු කළාද කියලා බලන්න.',
  },
  unknown: {
    type: 'other',
    en: 'This line does not follow from the line before it. Compare the two lines term by term to see what changed.',
    si: 'මේ පේළිය කලින් පේළියෙන් එන්නේ නැහැ. පේළි දෙක පදයෙන් පදය සසඳා බලන්න.',
  },
};

type Fn = (scope: Scope) => number;
const fn = (n: RawNode): Fn => (scope) => evaluate(n, scope);
const inside = (n: RawNode): RawNode => (n.type === 'ParenthesisNode' ? inside(n.content!) : n);

/** Splits a sum into its signed terms. */
function terms(node: RawNode, sign = 1): { sign: number; node: RawNode }[] {
  const n = inside(node);
  if (n.type === 'OperatorNode' && n.args?.length === 2 && (n.op === '+' || n.op === '-'))
    return [...terms(n.args[0], sign), ...terms(n.args[1], n.op === '-' ? -sign : sign)];
  if (n.type === 'OperatorNode' && n.args?.length === 1 && n.op === '-') return terms(n.args[0], -sign);
  return [{ sign, node: n }];
}
const isSum = (n: RawNode) => terms(n).length > 1;
const isFraction = (n: RawNode) => n.type === 'OperatorNode' && n.op === '/';

/** Every place where "outside × (sum)" appears, with what each mistake would add. */
function bracketSlips(node: RawNode, sign = 1): { slip: Slip; change: Fn }[] {
  const out: { slip: Slip; change: Fn }[] = [];
  for (const t of terms(node, sign)) {
    const n = t.node;
    if (n.type !== 'OperatorNode' || !n.args) continue;
    if (n.op === '*' && n.args.length === 2) {
      const [a, b] = n.args.map(inside);
      for (const [outer, sum] of [[a, b], [b, a]] as const) {
        if (!isSum(sum) || isSum(outer)) continue;
        const rest = terms(sum).slice(1);
        const k = fn(outer);
        const tail: Fn = (s) => rest.reduce((v, r) => v + t.sign * r.sign * evaluate(r.node, s), 0);
        out.push({ slip: 'bracket', change: (s) => tail(s) * (1 - k(s)) });
        out.push({ slip: 'bracket-sign', change: (s) => -2 * k(s) * tail(s) });
      }
    }
    if (n.op === '^' && isSum(n.args[0]) && evaluate(n.args[1]) === 2) {
      const base = n.args[0];
      const parts = terms(base);
      const squares = (keepSign: boolean): Fn => (s) =>
        t.sign * (parts.reduce((v, p) => v + evaluate(p.node, s) ** 2 * (keepSign ? p.sign : 1), 0) - evaluate(base, s) ** 2);
      out.push({ slip: 'square', change: squares(false) }, { slip: 'square', change: squares(true) });
    }
  }
  return out;
}

const POINTS = [1.3, 2.7, -3.4, 5.1, 0.6];
function sameFn(a: Fn, b: Fn, vars: string[]): boolean {
  let tested = 0;
  for (let i = 0; i < POINTS.length; i++) {
    const scope = Object.fromEntries(vars.map((v, j) => [v, POINTS[(i + 2 * j) % POINTS.length] + j]));
    const x = a(scope);
    const y = b(scope);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (Math.abs(x - y) > 1e-7 * Math.max(1, Math.abs(x))) return false;
    tested++;
  }
  return tested >= 2;
}

function slipInExpression(prev: RawNode, now: RawNode, vars: string[]): Slip {
  const target = fn(now);
  const base = fn(prev);
  const hit = (candidate: Fn) => sameFn(candidate, target, vars);
  const parts = terms(prev);

  if (parts.length === 2 && parts.some((p) => isFraction(p.node))) {
    const one: RawNode = { type: 'ConstantNode', value: 1 };
    const [a, b] = parts.map((p) => ({
      sign: p.sign,
      top: isFraction(p.node) ? p.node.args![0] : p.node,
      bottom: isFraction(p.node) ? p.node.args![1] : one,
    }));
    const tops: Fn = (s) => a.sign * evaluate(a.top, s) + b.sign * evaluate(b.top, s);
    const da = fn(a.bottom);
    const db = fn(b.bottom);
    if (hit((s) => tops(s) / (da(s) + db(s))) || hit((s) => tops(s) / Math.abs(da(s) - db(s)))) return 'add-across';
    if (hit((s) => tops(s) / (da(s) * db(s)))) return 'tops-not-scaled';
    const [na, nb] = [da({}), db({})];
    if (Number.isInteger(na) && Number.isInteger(nb) && hit((s) => tops(s) / lcm(na, nb))) return 'tops-not-scaled';
    if (b.sign < 0 && isSum(b.top)) {
      const [first, ...rest] = terms(b.top);
      const wrongTop: Fn = (s) => first.sign * evaluate(first.node, s) - rest.reduce((v, r) => v + r.sign * evaluate(r.node, s), 0);
      if (hit((s) => (a.sign * evaluate(a.top, s)) / da(s) - wrongTop(s) / db(s))) return 'minus-spreads';
    }
  }

  if (parts.length === 1 && isFraction(parts[0].node)) {
    const [top, bottom] = parts[0].node.args!.map(inside);
    const upper = terms(top);
    const lower = terms(bottom);
    const without = (list: typeof upper, skip: (typeof upper)[number]): Fn => (s) =>
      list.filter((p) => p !== skip).reduce((v, p) => v + p.sign * evaluate(p.node, s), 0);
    if (upper.length > 1)
      for (const skip of upper) {
        const rest = without(upper, skip);
        if (hit(rest) || hit((s) => rest(s) + 1) || hit((s) => rest(s) / evaluate(bottom, s))) return 'cancel-term';
        if (lower.length > 1) for (const cut of lower) if (hit((s) => rest(s) / without(lower, cut)(s))) return 'cancel-term';
      }
  }

  for (const { slip, change } of bracketSlips(prev)) if (hit((s) => base(s) + change(s))) return slip;
  if (parts.length > 1) for (const p of parts) if (hit((s) => base(s) - 2 * p.sign * evaluate(p.node, s))) return 'bracket-sign';
  const before = toRational(prev);
  const after = toRational(now);
  const shape = (r: typeof before) => (r ? [...r.n.keys()].sort().join() : '');
  return before && after && shape(before) === shape(after) ? 'arithmetic' : 'unknown';
}

function slipInEquation(prev: Statement, now: Statement, truth: SolutionSet): Slip {
  const v = truth.variable;
  const got = solve(now);
  if (!got) return 'unknown';
  if (truth.kind === 'ray' && got.kind === 'ray' && Math.abs(truth.bound - got.bound) < 1e-9) return 'flip';
  const target = got.kind === 'values' ? got.values[0] : got.kind === 'ray' ? got.bound : NaN;
  if (!Number.isFinite(target)) return 'unknown';
  const left = terms(raw(prev.left));
  const right = terms(raw(prev.right!));
  const D: Fn = (s) => evaluate(prev.left, s) - evaluate(prev.right!, s);
  /** Where a straight line crosses zero. */
  const root = (f: Fn): number => {
    const c = f({ [v]: 0 });
    const m = f({ [v]: 1 }) - c;
    return Math.abs(m) < 1e-12 ? NaN : -c / m;
  };
  const hit = (f: Fn) => Math.abs(root(f) - target) < 1e-7;
  const hasLetter = (n: RawNode) => !Number.isFinite(evaluate(n, {}));

  // a·x = c, then x = c − a, c + a, c × a or a ÷ c
  if (left.length === 1 && right.length === 1) {
    const [side, other] = hasLetter(left[0].node) ? [left[0], right[0]] : [right[0], left[0]];
    const a = side.sign * evaluate(side.node, { [v]: 1 });
    const c = other.sign * evaluate(other.node, { [v]: 0 });
    if ([c - a, c + a, c * a, a / c].some((x) => Math.abs(x - target) < 1e-9)) return 'coefficient';
  }
  for (const { slip, change } of [...bracketSlips(raw(prev.left), 1), ...bracketSlips(raw(prev.right!), -1)])
    if (hit((s) => D(s) + change(s))) return slip;
  const all = [...left.map((t) => ({ ...t, side: 1 })), ...right.map((t) => ({ ...t, side: -1 }))];
  if (all.length > 2) for (const t of all) if (hit((s) => D(s) - 2 * t.side * t.sign * evaluate(t.node, s))) return 'sign-move';
  const scales = new Set<number>();
  for (const t of all) {
    if (isFraction(t.node)) scales.add(evaluate(t.node.args![1], {}));
    const k = hasLetter(t.node) ? evaluate(t.node, { [v]: 1 }) : NaN;
    if (Number.isFinite(k) && k !== 0 && k !== 1) scales.add(1 / k);
  }
  const dens = [...scales].filter((k) => Number.isInteger(k) && k > 1);
  if (dens.length > 1) scales.add(dens.reduce(lcm));
  for (const k of scales)
    if (Number.isFinite(k))
      for (const t of all) if (hit((s) => k * D(s) + (1 - k) * t.side * t.sign * evaluate(t.node, s))) return 'not-every-term';
  // Same letters in the same places, but a different number.
  const count = (s: Statement) => terms(raw(s.left)).length + terms(raw(s.right!)).length;
  return count(now) <= count(prev) ? 'arithmetic' : 'unknown';
}

const OP_TEX: Record<string, string> = { '=': '=', '<': '<', '>': '>', '<=': '\\le', '>=': '\\ge' };

/** Puts both tops over one denominator, showing each multiplication. */
function commonDenominatorLine(node: RawNode): string | null {
  const parts = terms(node);
  if (parts.length < 2 || !parts.some((p) => isFraction(p.node))) return null;
  const bottoms = parts.map((p) => (isFraction(p.node) ? evaluate(p.node.args![1], {}) : 1));
  if (!bottoms.every(Number.isInteger)) return null;
  const common = bottoms.reduce(lcm);
  const top = parts.map((p, i) => {
    const n = isFraction(p.node) ? p.node.args![0] : p.node;
    const exact = toRational(n);
    const body = exact ? rationalTex(exact) : '';
    const times = common / bottoms[i];
    const sign = p.sign < 0 ? '- ' : i ? '+ ' : '';
    const piece = isSum(n) ? `(${body})` : body;
    return `${sign}${times === 1 ? piece : isSum(n) ? `${times}${piece}` : `${times} \\times ${piece}`}`;
  });
  return `$= \\frac{${top.join(' ')}}{${common}}$`;
}

/** The next right lines after a good step, written the way a teacher would. */
export function solveOut(s: Statement): string[] {
  if (s.kind === 'expression') {
    const exact = toRational(raw(s.left));
    if (!exact) return [];
    const middle = commonDenominatorLine(raw(s.left));
    return [...(middle ? [middle] : []), `$= ${rationalTex(exact)}$`];
  }
  const answer = solve(s);
  if (!answer) return [];
  const op = OP_TEX[s.op!];
  const v = answer.variable;
  const final =
    answer.kind === 'values'
      ? `$${answer.values.map((x) => `${v} = ${numberTex(x)}`).join('$ or $')}$`
      : answer.kind === 'ray'
        ? `$${v} ${OP_TEX[answer.op]} ${numberTex(answer.bound)}$`
        : showSolutions(answer);
  const line = (n: RawNode) => {
    const b = evaluate(n, { [v]: 0 });
    const a = evaluate(n, { [v]: 1 }) - b;
    return Number.isFinite(a) && Number.isFinite(b) && Math.abs(evaluate(n, { [v]: 7.5 }) - (7.5 * a + b)) < 1e-7 ? { a, b } : null;
  };
  const l = line(raw(s.left));
  const r = line(raw(s.right!));
  if (!l || !r) return [final];
  const side = ({ a, b }: { a: number; b: number }) => {
    const x = a === 0 ? '' : a === 1 ? v : a === -1 ? `-${v}` : `${numberTex(a)}${v}`;
    if (!x) return numberTex(b);
    return b === 0 ? x : `${x} ${b < 0 ? '-' : '+'} ${numberTex(Math.abs(b))}`;
  };
  const lines: string[] = [];
  const dens = [l.a, l.b, r.a, r.b].map((x) => Number(showNumber(x).split('/')[1] ?? 1));
  const k = dens.reduce(lcm, 1);
  const L = { a: l.a * k, b: l.b * k };
  const R = { a: r.a * k, b: r.b * k };
  if (k > 1) lines.push(`$${side(L)} ${op} ${side(R)}$ (every term × ${k})`);
  else if (/\(/.test(s.source)) lines.push(`$${side(L)} ${op} ${side(R)}$`);
  const a = L.a - R.a;
  if (a !== 1 && (R.a !== 0 || L.b !== 0)) lines.push(`$${side({ a, b: 0 })} ${op} ${numberTex(R.b - L.b)}$`);
  lines.push(final);
  return [...new Set(lines)];
}

export function statementTex(s: Statement): string {
  const side = (n: unknown) =>
    (n as { toTex: (o: object) => string })
      .toTex({ parenthesis: 'auto', implicit: 'hide' })
      .replace(/\s*~\s*/g, ' ')
      .replace(/(\d|\))\s*\\cdot\s*(?=[a-z(\\])/gi, '$1')
      .replace(/([a-z])\s*\\cdot\s*(?=[a-z])/gi, '$1')
      .replace(/\\left\(/g, '(')
      .replace(/\\right\)/g, ')');
  return s.right ? `${side(s.left)} ${OP_TEX[s.op!]} ${side(s.right)}` : side(s.left);
}

function isSimplest(now: Statement, truth: Statement): boolean {
  const exact = toRational(raw(truth.left));
  if (!exact) return false;
  const tidy = (t: string) => t.replace(/[\s*]/g, '');
  return tidy(rationalText(exact)) === tidy(now.source) || (terms(raw(now.left)).length === 1 && !/[+-].*\(|\).*[+-]/.test(now.source) && tidy(rationalText(toRational(raw(now.left))!)).length >= tidy(now.source).length);
}

const COMMANDS = /\\?(?:sqrt|frac|times|cdot|leq?|geq?|div|left|right|abc|xyz|pqr)/g;
/** Reads one line of working. Drops "so", "Rs." and units, and refuses English sentences. */
function readLine(text: string): Statement | null {
  const line = text
    .replace(/^\s*(?:∴|=>|⇒|(?:so|then|therefore|hence|ans|answer)\b)\s*[:,]?\s*/i, '')
    .replace(/\bRs\.?\s*/gi, '')
    .replace(/(\d)\s*(?:cm|km|kg|ml|years?|rupees|marks?|met(?:re|er)s?)\b\.?\s*$/i, '$1');
  return /[a-z]{3,}/i.test(line.replace(COMMANDS, ' ')) ? null : parseStatement(line);
}

export function diagnose(question: string, working: string[]): Diagnosis | null {
  const lines = working.map((l) => l.trim()).filter(Boolean);
  const fromQuestion = findStatements(question);
  /** The question was words only, so line 1 is the starting point and cannot be judged. */
  const assumed = !fromQuestion.length;
  const first = fromQuestion[0] ?? (lines[0] ? readLine(lines[0]) : null);
  if (!first || !lines.length) return null;
  const equations = fromQuestion.filter((s) => s.kind === 'equation');
  const pair = equations.length >= 2 ? solvePair(equations[0], equations[1]) : null;
  const truth = first.kind === 'expression' ? null : solve(first);
  if (first.kind !== 'expression' && !truth && !pair) return null;

  const steps: DoctorStep[] = [];
  const known = new Set<string>();
  let firstError: number | null = null;
  let slip: Slip = 'unknown';
  let lastGood = first;
  let finished = false;
  let readable = 0;

  lines.forEach((text, index) => {
    const n = index + 1;
    let ok: boolean | null = null;
    let now: Statement | null = null;
    if (first.kind === 'expression') {
      for (const segment of text.split('=').map((p) => p.trim()).filter(Boolean)) {
        const s = readLine(segment);
        if (s?.kind !== 'expression') continue;
        const same = equivalent(first.left, s.left);
        if (same === null) continue;
        now = s;
        ok = same;
        if (!same) break;
        if (firstError === null) lastGood = s;
      }
      if (ok && now) finished = isSimplest(now, first);
    } else {
      now = readLine(text);
      if (now?.right) {
        const vars = variablesOf(now.left, now.right);
        if (!vars.length) ok = Math.abs(evaluate(now.left) - evaluate(now.right)) < 1e-7;
        else if (pair) {
          const gap = evaluate(now.left, pair) - evaluate(now.right, pair);
          ok = Number.isFinite(gap) ? Math.abs(gap) < 1e-7 : null;
          if (ok && raw(now.left).type === 'SymbolNode' && Number.isFinite(evaluate(now.right))) known.add(vars[0]);
          finished = known.size === 2;
        } else if (truth && vars.length === 1 && vars[0] === truth.variable) {
          const got = solve(now);
          ok = got ? sameSolutions(got, truth) : false;
          finished = !!ok && raw(now.left).type === 'SymbolNode' && Number.isFinite(evaluate(now.right));
        }
        if (ok && vars.length && firstError === null) lastGood = now;
      }
    }
    if (ok !== null) readable++;
    if (ok === false && firstError === null) {
      firstError = n;
      if (!now) slip = 'unknown';
      else if (first.kind === 'expression') slip = slipInExpression(raw(lastGood.left), raw(now.left), variablesOf(first.left));
      else if (!variablesOf(now.left, now.right).length) slip = 'arithmetic';
      else if (pair) slip = 'pair';
      else if (truth) slip = slipInEquation(lastGood, now, truth);
    }
    steps.push({
      n,
      studentText: text,
      isCorrect: ok !== false,
      note:
        ok === null
          ? 'The app could not read this line, so it was not checked.'
          : ok
            ? firstError !== null ? '' : assumed && n === 1 ? 'We start from this line. Check that it matches your question.' : 'This line is right.'
            : firstError === n ? 'The first mistake is here.' : 'This follows from the mistake above.',
    });
  });
  if (!readable) return null;

  const fixLines = pair
    ? [`$${Object.entries(pair).map(([k, x]) => `${k} = ${numberTex(x)}`).join(',\\; ')}$`]
    : solveOut(lastGood);
  if (firstError === null && assumed && question.trim())
    return {
      steps,
      firstErrorStep: null,
      errorType: 'other',
      explanation: `Each line follows from the one before. The app could not read the question as maths, so check yourself that line 1 matches it.${finished ? '' : ' It is not finished yet.'}`,
      explanationSi: `හැම පේළියක්ම කලින් පේළියට ගැළපෙනවා. නමුත් ප්‍රශ්නය ගණිතය විදියට කියවන්න බැරි වුණා. ඒ නිසා 1 වෙනි පේළිය ප්‍රශ්නයට ගැළපෙනවාද කියලා ඔයාම බලන්න.${finished ? '' : ' තාම ඉවර නැහැ.'}`,
      fix: finished ? '' : fixLines.join('\n'),
      finished,
    };
  if (firstError === null)
    return {
      steps,
      firstErrorStep: null,
      errorType: 'other',
      explanation: finished ? 'Every line is right. Well done.' : 'Every line so far is right, but it is not finished yet. Keep going from your last line.',
      explanationSi: finished ? 'සියලු පේළි හරි. හොඳයි!' : 'මෙතෙක් සියලු පේළි හරි, නමුත් තවම ඉවර නැහැ. අවසන් පේළියෙන් ඉදිරියට කරගෙන යන්න.',
      fix: finished ? '' : fixLines.join('\n'),
      finished,
    };
  const info = SLIPS[slip as Slip];
  return {
    steps,
    firstErrorStep: firstError,
    errorType: info.type,
    explanation: info.en,
    explanationSi: info.si,
    fix: [`Go back to $${pair ? equations.slice(0, 2).map(statementTex).join('$ and $') : statementTex(lastGood)}$`, ...fixLines].join('\n'),
    finished: false,
    quickTest: QUICK_TESTS[slip as Slip],
  };
}
