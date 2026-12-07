/** Turns common Grade 9 story sentences into equations with fixed rules. */
import type { Chip, Envelope, TranslationResult } from '@/types';
import { solveOut } from '@/lib/math/diagnose';
import { numberTex } from '@/lib/math/algebra';
import { parseStatement } from '@/lib/math/parse';
import { solvePair, substituteBack } from '@/lib/math-verify';
import { splitChips } from './start-kit';

const WORD_NUMBERS: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twice: '2 times', double: '2 times', half: '1/2 of' };
const tidy = (text: string) =>
  text
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twice|double)\b/gi, (w) => WORD_NUMBERS[w.toLowerCase()])
    .replace(/(\d),(\d{3})/g, '$1$2')
    .replace(/(Rs\.?|LKR|rupees)\s*(?=\d)/gi, '');
const co = (n: number) => (n === 1 ? '' : String(n));
const single = (w: string) => w.replace(/ies$/, 'y').replace(/(ch|sh|x|s)es$/, '$1').replace(/s$/, '');

type Found = Pick<TranslationResult, 'variables' | 'equations'> & { tag?: (chip: Chip) => string | undefined };

function shopBills(t: string): Found | null {
  const bills = [...t.matchAll(/(\d+)\s+([a-z ]+?)\s+and\s+(?:an? |(\d+)\s+)([a-z ]+?)\s+(?:cost|costs|together cost|for|are|is)\s+(\d+)/gi)];
  if (bills.length < 2) return null;
  const [one, two] = bills;
  const names = [single(one[2].trim()), single(one[4].trim())];
  if (names[0] === names[1]) return null;
  let [p, q] = names.map((n) => n.split(' ').pop()![0].toLowerCase());
  if (p === q) [p, q] = ['x', 'y'];
  const equation = (b: RegExpMatchArray) => {
    const count: Record<string, number> = { [single(b[2].trim())]: Number(b[1]), [single(b[4].trim())]: Number(b[3] ?? 1) };
    return names.every((n) => n in count) ? `${co(count[names[0]])}${p} + ${co(count[names[1]])}${q} = ${b[5]}` : null;
  };
  const equations = [equation(one), equation(two)];
  if (!equations[0] || !equations[1]) return null;
  return {
    variables: [{ symbol: p, meaning: `price of one ${names[0]}` }, { symbol: q, meaning: `price of one ${names[1]}` }],
    equations: equations as string[],
    tag: (chip) => bills.map((b, i) => (tidy(chip.text).includes(b[0]) ? equations[i]! : undefined)).find(Boolean),
  };
}
function fixedPlusRate(t: string): Found | null {
  const start = t.match(/(\d+)\s+(?:to start|fixed|first|as a (?:fixed|starting) charge|starting charge|for the start|once|joining)/i) ?? t.match(/(?:fixed charge|starting charge|start(?:s)? (?:at|with)|fixed fee)\s*(?:of|is)?\s*(\d+)/i);
  const rate = t.match(/(\d+)\s+(?:for|per|a)\s*(?:every|each)?\s*(kilometre|km|minute|hour|day|month|stop|page|item|kilometer)/i);
  const total = t.match(/(?:paid|cost|total|bill|charged|fare)\s*(?:is|was|of|came to|him|her)?\s*(\d+)/i);
  if (!start || !rate || !total || total[1] === start[1]) return null;
  const v = rate[2][0].toLowerCase();
  return {
    variables: [{ symbol: v, meaning: `number of ${rate[2].replace(/^km$/, 'kilometre')}s` }],
    equations: [`${start[1]} + ${rate[1]}${v} = ${total[1]}`],
    tag: (chip) => { const c = tidy(chip.text); return c.includes(`${rate[1]} `) && /every|each|per/i.test(c) ? `${start[1]} + ${rate[1]}${v}` : c.includes(total[1]) ? `= ${total[1]}` : undefined; },
  };
}
function olderAndSum(t: string): Found | null {
  const more = t.match(/([\w ]+?) is (\d+) (?:years? )?(older|younger|more|less) than ([\w ]+?)[.,]/i);
  const sum = t.match(/(?:add up to|sum of (?:their|the) ages is|total(?: age)? is|sum is|together (?:they are|is)?)\s*(\d+)/i);
  if (!more || !sum) return null;
  const [small, big] = /older|more/i.test(more[3]) ? [more[4], more[1]] : [more[1], more[4]];
  return { variables: [{ symbol: 'a', meaning: `age of ${small.trim()} (${big.trim()} is a + ${more[2]})` }], equations: [`a + a + ${more[2]} = ${sum[1]}`], tag: (c) => (c.text.includes(more[2]) && /than/.test(c.text) ? `a + ${more[2]}` : c.text.includes(sum[1]) ? `= ${sum[1]}` : undefined) };
}
function rectangle(t: string): Found | null {
  const more = t.match(/(\d+)\s*(?:cm|m|metres?)?\s*(longer|shorter|more|less) than (?:it is wide|its width|the width|its length|the length)/i);
  const times = t.match(/(\d+) times (?:its|the|as long as it is) ?(?:width|wide)?/i);
  const edge = t.match(/perimeter (?:is|of|of the \w+ is)?\s*(\d+)/i);
  if (!edge || (!more && !times)) return null;
  const length = more ? `w ${/longer|more/i.test(more[2]) ? '+' : '-'} ${more[1]}` : `${times![1]}w`;
  return { variables: [{ symbol: 'w', meaning: `width (the length is ${length})` }], equations: [`2(w + ${length}) = ${edge[1]}`], tag: (c) => (/perimeter/i.test(c.text) ? `= ${edge[1]}` : /than|times/i.test(c.text) ? length : undefined) };
}
function sumAndDifference(t: string): Found | null {
  const sum = t.match(/sum of (?:the )?(?:2|two) numbers is (\d+)/i) ?? t.match(/(?:2|two) numbers add up to (\d+)/i);
  const diff = t.match(/difference(?: between them)?(?: of the numbers)? is (\d+)/i);
  if (!sum || !diff) return null;
  return { variables: [{ symbol: 'x', meaning: 'bigger number' }, { symbol: 'y', meaning: 'smaller number' }], equations: [`x + y = ${sum[1]}`, `x - y = ${diff[1]}`], tag: (c) => (/sum|add up/i.test(c.text) ? `x + y = ${sum[1]}` : /difference/i.test(c.text) ? `x - y = ${diff[1]}` : undefined) };
}
function mysteryNumber(t: string): Found | null {
  if (!/\bnumber\b/i.test(t)) return null;
  const result = t.match(/(?:result|answer|total)?\s*(?:is|gives|equals|get|to get)\s*(\d+)\s*[.?]?(?:\s|$)/i);
  const times = t.match(/(\d+) times (?:a|the|this) number/i) ?? t.match(/multipl(?:y|ied)\s*(?:a number|it)?\s*by (\d+)/i);
  const plus = t.match(/(?:add(?:ed)?|plus|increased by|more)\s*(\d+)/i) ?? t.match(/(\d+)\s*(?:is added|more than)/i);
  const minus = t.match(/(?:subtract(?:ed)?|minus|decreased by|take away)\s*(\d+)/i) ?? t.match(/(\d+)\s*(?:is subtracted|less than|is taken away)/i);
  if (!result || !(times || plus || minus)) return null;
  const tail = plus ? ` + ${plus[1]}` : minus ? ` - ${minus[1]}` : '';
  return { variables: [{ symbol: 'x', meaning: 'number we want' }], equations: [`${times ? times[1] : ''}x${tail} = ${result[1]}`] };
}

export function builtInTranslate(text: string): Envelope<TranslationResult> {
  const t = tidy(text);
  const found = shopBills(t) ?? fixedPlusRate(t) ?? olderAndSum(t) ?? rectangle(t) ?? sumAndDifference(t) ?? mysteryNumber(t);
  const chips = splitChips(text).map((c) => ({ ...c, maths: c.role === 'given' ? found?.tag?.(c) : undefined }));
  if (!found)
    return {
      engine: 'built-in',
      verification: { status: 'unchecked', detail: 'No equation was made.' },
      data: { chips, variables: [], equations: [], tiles: [], steps: [], note: 'The facts are marked, but this story does not match the patterns the app knows offline. Try building the equation yourself, or add an AI key in Settings.' },
    };
  const statements = found.equations.map((e) => parseStatement(e)!);
  const pair = statements.length > 1 ? solvePair(statements[0], statements[1]) : null;
  const answer = pair ? Object.entries(pair).map(([k, v]) => `${k} = ${numberTex(v)}`).join(',\\; ') : '';
  const lines = pair ? [`Subtract or add the equations to remove one letter.`, `$${answer}$`] : solveOut(statements[0]);
  const plain = pair ? Object.entries(pair).map(([k, v]) => `${k} = ${v}`).join(', ') : lines.at(-1)!.replace(/\$/g, '');
  const back = substituteBack(found.equations.join(';'), plain);
  const ok = back.length > 0 && back.every((b) => b.equal);
  return {
    engine: 'built-in',
    verification: { status: ok ? 'verified' : 'unchecked', computed: plain, detail: ok ? 'The answer was put back into the equations and both sides matched. Check that the equations match the story.' : 'The app could not check this one.' },
    data: {
      chips,
      variables: found.variables,
      equations: found.equations,
      tiles: tilesFor(found.equations),
      steps: [...found.variables.map((v) => `Let $${v.symbol}$ be the ${v.meaning}.`), ...found.equations.map((e) => `$${e}$`), ...lines],
    },
  };
}

/** Breaks equations into pieces and adds two wrong ones. */
export function tilesFor(equations: string[]): string[] {
  const pieces = equations.flatMap((e) => e.match(/\d*[a-z]|\d+|[+\-=()×]/gi) ?? []);
  const letters = [...new Set(pieces.filter((p) => /[a-z]/i.test(p)).map((p) => p.replace(/\d/g, '')))];
  const extra = ['-', ...(letters[0] ? [`${Number(pieces.find((p) => /^\d+[a-z]/i.test(p))?.replace(/\D/g, '') ?? 1) + 1}${letters[0]}`] : [])];
  return [...new Set([...pieces, ...extra])].sort((a, b) => Number(/[+\-=()]/.test(a)) - Number(/[+\-=()]/.test(b)) || a.localeCompare(b));
}
