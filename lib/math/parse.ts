import { create, parseDependencies, type MathNode } from 'mathjs/number';

const math = create({ parseDependencies });

export type Relation = '=' | '<' | '>' | '<=' | '>=';
export interface Statement {
  kind: 'expression' | 'equation' | 'inequality';
  left: MathNode;
  right?: MathNode;
  op?: Relation;
  /** Cleaned text, handy for showing and comparing. */
  source: string;
}
export type Scope = Record<string, number>;

const FUNCTIONS = new Set(['sqrt', 'abs']);
const SUPERSCRIPTS: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
};

/** Reads the matching {...} group that starts at `open`. */
function group(text: string, open: number): [string, number] {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    if (text[i] === '}' && --depth === 0) return [text.slice(open + 1, i), i + 1];
  }
  return [text.slice(open + 1), text.length];
}

function fromTex(text: string): string {
  let out = text.replace(/\\(left|right|,|;|!|quad)/g, '').replace(/\\[dt]frac/g, '\\frac');
  for (let at = out.indexOf('\\frac'); at >= 0; at = out.indexOf('\\frac')) {
    const [top, afterTop] = group(out, at + 5);
    const [bottom, end] = group(out, afterTop);
    out = `${out.slice(0, at)}((${top})/(${bottom}))${out.slice(end)}`;
  }
  for (let at = out.indexOf('\\sqrt'); at >= 0; at = out.indexOf('\\sqrt')) {
    const [inside, end] = group(out, at + 5);
    out = `${out.slice(0, at)}sqrt(${inside})${out.slice(end)}`;
  }
  return out
    .replace(/\\(times|cdot)/g, '*')
    .replace(/\\div/g, '/')
    .replace(/\\leq?(?![a-z])/g, '<=')
    .replace(/\\geq?(?![a-z])/g, '>=')
    .replace(/\\lt(?![a-z])/g, '<')
    .replace(/\\gt(?![a-z])/g, '>')
    .replace(/\\pi/g, 'pi')
    .replace(/[{}]/g, (c) => (c === '{' ? '(' : ')'));
}

/** Turns what students type (x², ×, ½, 3(x+1), xy) into plain maths text. */
export function normalise(input: string): string {
  let s = fromTex(input.replace(/\$/g, ''))
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => `^${[...m].map((c) => SUPERSCRIPTS[c]).join('')}`)
    .replace(/½/g, '(1/2)')
    .replace(/¼/g, '(1/4)')
    .replace(/¾/g, '(3/4)')
    .replace(/[×·∙]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/≤|=</g, '<=')
    .replace(/≥|=>/g, '>=')
    .replace(/π/g, 'pi')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([0-9a-z]+)/gi, 'sqrt($1)')
    .replace(/[[]/g, '(')
    .replace(/[\]]/g, ')')
    .replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
    .trim();
  // Letters side by side are a product (xy), except the few names we know.
  s = s.replace(/[a-z]+/gi, (word) => {
    if (FUNCTIONS.has(word) || word === 'pi') return word;
    return [...word].join('*');
  });
  // x(x+1) is a product, not a function call.
  s = s.replace(/([a-z]+|\d|\))\s*\(/gi, (m, before: string) =>
    FUNCTIONS.has(before) ? m : `${before}*(`,
  );
  return s.replace(/\)\s*([a-z0-9])/gi, ')*$1');
}

function allowed(node: MathNode): boolean {
  let ok = true;
  node.traverse((n: MathNode) => {
    const type = n.type as string;
    if (type === 'FunctionNode') {
      if (!FUNCTIONS.has((n as unknown as { fn: { name: string } }).fn.name)) ok = false;
    } else if (!['ConstantNode', 'SymbolNode', 'OperatorNode', 'ParenthesisNode'].includes(type)) ok = false;
  });
  return ok;
}

export function parseExpression(input: string): MathNode | null {
  const text = normalise(input);
  if (!text || !/[0-9a-z]/i.test(text)) return null;
  try {
    const node = math.parse(text);
    return allowed(node) ? node : null;
  } catch {
    return null;
  }
}

/** Removes labels such as "Step 2:", "Answer =", "∴" that students add. */
export function stripLabels(line: string): string {
  return line
    .replace(/^\s*(step\s*)?\(?\d{1,2}\s*[).:]\s+/i, '')
    .replace(/^\s*(answer|ans|therefore|so|hence|then|solution)\s*[:,]?\s+/i, '')
    .replace(/^[\s∴⇒→•*-]*(?=[a-z0-9(=√\\])/i, (m) => (m.includes('-') ? '-' : ''))
    .trim();
}

export function parseStatement(input: string): Statement | null {
  const source = stripLabels(input).replace(/^=\s*/, '').replace(/\s+/g, ' ');
  const text = normalise(source);
  const parts = text.split(/(<=|>=|=|<|>)/);
  if (parts.length === 1) {
    const left = parseExpression(source);
    return left ? { kind: 'expression', left, source } : null;
  }
  if (parts.length !== 3) return null;
  const left = parseExpression(parts[0]);
  const right = parseExpression(parts[2]);
  if (!left || !right) return null;
  const op = parts[1] as Relation;
  return { kind: op === '=' ? 'equation' : 'inequality', left, right, op, source };
}

export function variablesOf(...nodes: (MathNode | undefined)[]): string[] {
  const names = new Set<string>();
  for (const node of nodes)
    node?.traverse((n: MathNode, _path: string, parent: MathNode | null) => {
      const symbol = n as unknown as { type: string; name: string };
      if (symbol.type === 'SymbolNode' && symbol.name !== 'pi' && (parent as { type?: string } | null)?.type !== 'FunctionNode')
        names.add(symbol.name);
    });
  return [...names].sort();
}

interface RawNode {
  type: string;
  value?: number;
  name?: string;
  op?: string;
  args?: RawNode[];
  content?: RawNode;
  fn?: { name: string };
}
export const raw = (node: MathNode): RawNode => node as unknown as RawNode;

export function evaluate(node: MathNode | RawNode, scope: Scope = {}): number {
  const n = node as RawNode;
  if (n.type === 'ConstantNode') return Number(n.value);
  if (n.type === 'SymbolNode') return n.name === 'pi' ? Math.PI : (scope[n.name!] ?? NaN);
  if (n.type === 'ParenthesisNode') return evaluate(n.content!, scope);
  const a = (n.args ?? []).map((x) => evaluate(x, scope));
  if (n.type === 'FunctionNode') return n.fn!.name === 'sqrt' ? Math.sqrt(a[0]) : Math.abs(a[0]);
  if (a.length === 1) return n.op === '-' ? -a[0] : a[0];
  switch (n.op) {
    case '+': return a[0] + a[1];
    case '-': return a[0] - a[1];
    case '*': return a[0] * a[1];
    case '/': return a[0] / a[1];
    case '^': return a[0] ** a[1];
    default: return NaN;
  }
}
export type { RawNode };
