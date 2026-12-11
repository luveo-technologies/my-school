/** Practice questions made on the device, so practice works with no internet. */
import type { Problem, TopicId } from '@/types';
import { lcm, numberTex, rationalTex, rationalText, showNumber, toRational } from './algebra.ts';
import { checkAnswer } from '../math-verify.ts';
import { parseExpression, raw } from './parse.ts';

export type Rng = () => number;
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T,>(r: Rng, list: readonly T[]): T => list[Math.floor(r() * list.length)];
export function shuffled<T>(r: Rng, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const signed = (n: number) => (n < 0 ? `- ${-n}` : `+ ${n}`);
/** 1x is written x, -1x is written -x. */
const co = (n: number) => (n === 1 ? '' : n === -1 ? '-' : String(n));
const exact = (text: string) => toRational(raw(parseExpression(text)!))!;

type Extra = 'chips' | 'variables' | 'equations';
type Draft = Omit<Problem, 'id' | 'topic' | Extra> & Partial<Pick<Problem, Extra>>;
type Maker = (r: Rng) => Draft;
const m = (text: string, correct: boolean, why: string) => ({ text, correct, why });
const t = (text: string, why: string) => ({ text, why });

const algebraicFractions: Maker[] = [
  (r) => {
    const [a, b] = pick(r, [[2, 3], [3, 4], [2, 5], [4, 6], [3, 5], [4, 10]] as const);
    const minus = r() < 0.5;
    const L = lcm(a, b);
    const [p, q] = [L / a, L / b];
    const op = minus ? '-' : '+';
    const statement = `x/${a} ${op} x/${b}`;
    const value = exact(statement);
    const verb = minus ? 'subtract' : 'add';
    return {
      text: `Simplify $\\frac{x}{${a}} ${op} \\frac{x}{${b}}$.`,
      mode: 'expression',
      statement,
      answer: rationalText(value),
      answerTex: rationalTex(value),
      steps: [
        { text: `The smallest number that both ${a} and ${b} divide into is ${L}. Use it as the common denominator.` },
        { text: 'Multiply each top by the same number as its bottom.', tex: `\\frac{${p}x}{${L}} ${op} \\frac{${q}x}{${L}}` },
        { text: `The bottoms match now, so ${verb} only the tops.`, tex: `= ${rationalTex(value)}` },
      ],
      hints: [
        'Look at the two bottom numbers. Are they the same?',
        `This uses a common denominator. You need the LCM of ${a} and ${b}.`,
        `The LCM is ${L}, so the first fraction becomes $\\frac{${p}x}{${L}}$.`,
        `$\\frac{${p}x}{${L}} ${op} \\frac{${q}x}{${L}} = ${rationalTex(value)}$`,
      ],
      methods: [
        m('Change both fractions to the same denominator', true, 'Then only the tops need adding or subtracting.'),
        m('Add the tops and add the bottoms', false, 'Try it with numbers: $\\frac12 + \\frac12$ is 1, not $\\frac24$.'),
        m('Cross-multiply', false, 'That is for an equation. There is no equals sign here.'),
      ],
      explanationSi: `හරයන් (denominators) ${a} සහ ${b} වෙනස්. ඒ නිසා මුලින්ම පොදු හරය ${L} කරගන්න. ලවයන් (numerators) ද ඒ අනුව ගුණ කරලා, ඊට පස්සේ ලව විතරක් ${minus ? 'අඩු' : 'එකතු'} කරන්න.`,
      traps: minus
        ? [
            t(`\\frac{x}{${L * 2}}`, 'The bottoms must match, but there is no reason to double them.'),
            t('0', 'The tops look the same, but the bottoms are different, so the fractions are not equal.'),
            t(`\\frac{${p + q}x}{${L}}`, 'Check the sign between the two fractions.'),
          ]
        : [
            t(`\\frac{2x}{${a + b}}`, 'The bottoms were added. Only the tops are added.'),
            t(`\\frac{2x}{${L}}`, 'The tops were not changed to match the new bottom.'),
            t(`\\frac{${co(p - q)}x}{${L}}`, 'Check the sign between the two fractions.'),
          ],
    };
  },
  (r) => {
    const [a, b] = pick(r, [[2, 3], [3, 4], [2, 5], [3, 5]] as const);
    const c = int(r, 1, 5);
    const L = a * b;
    const statement = `(x + ${c})/${a} - x/${b}`;
    const value = exact(statement);
    return {
      text: `Write $\\frac{x + ${c}}{${a}} - \\frac{x}{${b}}$ as one fraction.`,
      mode: 'expression',
      statement,
      answer: rationalText(value),
      answerTex: rationalTex(value),
      steps: [
        { text: `The common denominator is ${L}.` },
        { text: 'Multiply each top. Keep the bracket so nothing is missed.', tex: `\\frac{${b}(x + ${c}) - ${a}x}{${L}}` },
        { text: 'Expand the bracket.', tex: `\\frac{${b}x + ${b * c} - ${a}x}{${L}}` },
        { text: 'Collect the x terms.', tex: `= ${rationalTex(value)}` },
      ],
      hints: [
        `The bottoms are ${a} and ${b}. What number do both divide into?`,
        'Use a common denominator, and put the top with two terms in a bracket.',
        `Start with $\\frac{${b}(x + ${c}) - ${a}x}{${L}}$.`,
        `$\\frac{${b}x + ${b * c} - ${a}x}{${L}} = ${rationalTex(value)}$`,
      ],
      methods: [
        m(`Use ${L} as the common denominator and keep brackets`, true, 'The bracket makes sure both terms on top are multiplied.'),
        m('Cancel the x on the top of both fractions', false, 'You can only cancel something that multiplies the whole top.'),
        m('Subtract the bottoms first', false, 'Bottoms are never subtracted. They must be made equal.'),
      ],
      explanationSi: `පොදු හරය (common denominator) ${L} වේ. පළමු ලවයේ පද දෙකක් තියෙන නිසා එය වරහනකට දාලා ${b} න් ගුණ කරන්න: ${b}(x + ${c}). ඊට පස්සේ වරහන ප්‍රසාරණය කරලා x පද එකතු කරන්න.`,
      traps: [
        t(`\\frac{${co(b - a)}x + ${c}}{${L}}`, `The ${c} was not multiplied by ${b}.`),
        t(`\\frac{${c}}{${L}}`, 'The tops were subtracted without changing them first.'),
        t(`\\frac{${b + a}x + ${b * c}}{${L}}`, 'The second fraction is subtracted, not added.'),
      ],
    };
  },
  (r) => {
    const k = int(r, 2, 5);
    const c = pick(r, [3, 5, 7]);
    const statement = `(${k}x + ${k * c})/${k * 2}`;
    const value = exact(statement);
    return {
      text: `Simplify $\\frac{${k}x + ${k * c}}{${k * 2}}$.`,
      mode: 'expression',
      statement,
      answer: rationalText(value),
      answerTex: rationalTex(value),
      steps: [
        { text: `${k} divides into both terms on top. Take it out as a factor.`, tex: `\\frac{${k}(x + ${c})}{${k * 2}}` },
        { text: `${k} now multiplies the whole top, so it can cancel with the bottom.`, tex: `= ${rationalTex(value)}` },
      ],
      hints: [
        'Do the two terms on top share a number?',
        'Factorise the top before you cancel anything.',
        `The top is $${k}(x + ${c})$.`,
        `$\\frac{${k}(x + ${c})}{${k * 2}} = ${rationalTex(value)}$`,
      ],
      methods: [
        m('Factorise the top, then cancel the common factor', true, 'A factor multiplies the whole top, so it is safe to cancel.'),
        m(`Cancel ${k}x with ${k * 2} straight away`, false, 'That leaves the other term on top untouched.'),
        m('Split off the number term and ignore it', false, 'Every term on top is part of the fraction.'),
      ],
      explanationSi: `ලවයේ (top) පද දෙකටම ${k} පොදුයි. මුලින්ම එය සාධකයක් (factor) ලෙස පිටතට ගන්න: ${k}(x + ${c}). දැන් ${k} මුළු ලවයම ගුණ කරන නිසා හරය සමඟ කපන්න පුළුවන්.`,
      traps: [
        t(`\\frac{x + ${k * c}}{2}`, 'Only the first term was divided.'),
        t(`x + ${c}`, 'The 2 left on the bottom was lost.'),
        t(`\\frac{${k}x + ${c}}{2}`, 'Only the second term was divided.'),
      ],
    };
  },
];

const linearEquations: Maker[] = [
  (r) => {
    const x = int(r, 2, 9);
    const c = int(r, 2, 4);
    const k = int(r, 2, 4);
    const a = c + k;
    const b = int(r, 2, 12);
    const d = k * x - b || 1;
    const bb = k * x - d;
    return {
      text: `Solve $${a}x - ${bb} = ${c}x ${signed(d)}$.`,
      mode: 'value',
      statement: `${a}x - ${bb} = ${c}x ${signed(d)}`,
      answer: String(x),
      answerTex: `x = ${x}`,
      steps: [
        { text: `Take ${c}x from both sides so x is only on the left.`, tex: `${k}x - ${bb} = ${d}` },
        { text: `Add ${bb} to both sides.`, tex: `${k}x = ${d + bb}` },
        { text: `Divide both sides by ${k}.`, tex: `x = ${x}` },
      ],
      hints: [
        'The letter is on both sides. Which side should it go to?',
        'Do the same thing to both sides until x is alone.',
        `Take ${c}x from both sides: $${k}x - ${bb} = ${d}$.`,
        `$${k}x = ${d + bb}$, so $x = ${x}$.`,
      ],
      methods: [
        m('Collect the x terms on one side and the numbers on the other', true, 'Then one division finishes it.'),
        m('Add the x terms from both sides together', false, 'They are on different sides, so one has to be taken away from both.'),
        m('Guess values of x until one works', false, 'It can work, but it is slow and fails when x is a fraction.'),
      ],
      explanationSi: `x දෙපැත්තේම තියෙනවා. මුලින්ම දෙපැත්තෙන්ම ${c}x අඩු කරන්න. ඊට පස්සේ දෙපැත්තටම ${bb} එකතු කරන්න. අවසානයේ x හි සංගුණකයෙන් (coefficient) බෙදන්න.`,
      traps: [
        t(`x = ${numberTex((d - bb) / k)}`, `${bb} should be added, not taken away.`),
        t(`x = ${numberTex((d + bb) / (a + c))}`, 'The x terms were added instead of subtracted.'),
        t(`x = ${d + bb}`, 'One more step: divide by the number in front of x.'),
      ],
    };
  },
  (r) => {
    const x = int(r, 2, 8);
    const k = int(r, 2, 5);
    const b = int(r, 1, 6);
    const c = int(r, 1, 9);
    const total = k * (x + b) - c;
    const left = k * b - c;
    return {
      text: `Solve $${k}(x + ${b}) - ${c} = ${total}$.`,
      mode: 'value',
      statement: `${k}(x + ${b}) - ${c} = ${total}`,
      answer: String(x),
      answerTex: `x = ${x}`,
      steps: [
        { text: `Expand the bracket. ${k} multiplies both terms inside.`, tex: `${k}x + ${k * b} - ${c} = ${total}` },
        { text: 'Put the plain numbers together.', tex: `${k}x ${left ? signed(left) : ''} = ${total}` },
        ...(left ? [{ text: `${left > 0 ? `Take ${left} from` : `Add ${-left} to`} both sides.`, tex: `${k}x = ${k * x}` }] : []),
        { text: `Divide by ${k}.`, tex: `x = ${x}` },
      ],
      hints: [
        'There is a bracket. Deal with it first.',
        'Expand: the number outside multiplies everything inside.',
        `$${k}(x + ${b})$ becomes $${k}x + ${k * b}$.`,
        `$${k}x = ${k * x}$, so $x = ${x}$.`,
      ],
      methods: [
        m('Expand the bracket, then undo each step', true, 'Everything becomes a simple equation.'),
        m(`Multiply only x by ${k}`, false, `The ${b} is inside the bracket, so it is multiplied too.`),
        m('Drop the bracket and add everything', false, 'The bracket shows a multiplication. It cannot just be removed.'),
      ],
      explanationSi: `මුලින්ම වරහන ප්‍රසාරණය කරන්න (expand). ${k} න් x සහ ${b} යන දෙකම ගුණ වෙනවා. ඊට පස්සේ සංඛ්‍යා එකතු කරලා, දෙපැත්තටම එකම දේ කරලා x තනි කරගන්න.`,
      traps: [
        t(`x = ${numberTex((total + c - b) / k)}`, `${b} was not multiplied by ${k}.`),
        t(`x = ${numberTex((total - c - k * b) / k)}`, `${c} should be added to both sides.`),
        t(`x = ${k * x}`, `Still to do: divide by ${k}.`),
      ],
    };
  },
  (r) => {
    const [a, b] = pick(r, [[2, 3], [3, 4], [2, 5], [4, 6]] as const);
    const L = lcm(a, b);
    const x = L * int(r, 1, 3);
    const total = x / a + x / b;
    const [p, q] = [L / a, L / b];
    return {
      text: `Solve $\\frac{x}{${a}} + \\frac{x}{${b}} = ${total}$.`,
      mode: 'value',
      statement: `x/${a} + x/${b} = ${total}`,
      answer: String(x),
      answerTex: `x = ${x}`,
      steps: [
        { text: `Multiply every term by ${L} to clear the fractions.`, tex: `${p}x + ${q}x = ${total * L}` },
        { text: 'Add the x terms.', tex: `${p + q}x = ${total * L}` },
        { text: `Divide by ${p + q}.`, tex: `x = ${x}` },
      ],
      hints: [
        'Fractions make this look hard. Can you get rid of them?',
        `Multiply every term by the LCM of ${a} and ${b}.`,
        `Multiply by ${L}: $${p}x + ${q}x = ${total * L}$.`,
        `$${p + q}x = ${total * L}$, so $x = ${x}$.`,
      ],
      methods: [
        m(`Multiply every term on both sides by ${L}`, true, 'The fractions disappear and a simple equation is left.'),
        m(`Multiply only the left side by ${L}`, false, 'Both sides must change in the same way.'),
        m(`Add the bottoms to get $\\frac{2x}{${a + b}}$`, false, 'Denominators are not added.'),
      ],
      explanationSi: `භාග ඉවත් කරගන්න සෑම පදයක්ම ${L} න් ගුණ කරන්න (${a} සහ ${b} හි කුඩාම පොදු ගුණාකාරය). දකුණු පැත්තත් ගුණ කරන්න අමතක කරන්න එපා.`,
      traps: [
        t(`x = ${numberTex(total / (p + q))}`, `The right side was not multiplied by ${L}.`),
        t(`x = ${numberTex((total * (a + b)) / 2)}`, 'The bottoms were added.'),
        t(`x = ${total * L}`, `Still to do: divide by ${p + q}.`),
      ],
    };
  },
];

const simultaneous: Maker[] = [
  (r) => {
    const x = int(r, 1, 7);
    const y = x + pick(r, [1, 2, 3]);
    const a = int(r, 2, 5);
    const b = int(r, 1, 4);
    const c = a + int(r, 1, 3);
    const p = a * x + b * y;
    const q = c * x - b * y;
    return {
      text: `Solve $${a}x + ${co(b)}y = ${p}$ and $${c}x - ${co(b)}y = ${q}$.`,
      mode: 'pair',
      statement: `${a}x + ${b}y = ${p}; ${c}x - ${b}y = ${q}`,
      answer: `x = ${x}, y = ${y}`,
      answerTex: `x = ${x},\\; y = ${y}`,
      steps: [
        { text: `The y terms are $+${co(b)}y$ and $-${co(b)}y$. Adding the equations removes y.`, tex: `${a + c}x = ${p + q}` },
        { text: `Divide by ${a + c}.`, tex: `x = ${x}` },
        { text: `Put $x = ${x}$ into the first equation.`, tex: `${a * x} + ${co(b)}y = ${p}` },
        { text: 'Solve for y.', tex: `y = ${y}` },
      ],
      hints: [
        'Two letters need two equations. Can one letter be removed?',
        'Look at the y terms. Same number, opposite signs, so add the equations.',
        `Adding gives $${a + c}x = ${p + q}$.`,
        `$x = ${x}$. Put it back: $${a * x} + ${co(b)}y = ${p}$, so $y = ${y}$.`,
      ],
      methods: [
        m('Add the two equations to remove y', true, 'The y terms are equal and opposite, so they cancel.'),
        m('Subtract the two equations to remove y', false, `Subtracting gives $${b * 2}y$, so y stays.`),
        m('Solve each equation on its own', false, 'One equation with two letters has many answers.'),
      ],
      explanationSi: `y පද දෙක එකම සංඛ්‍යාව, නමුත් ලකුණු ප්‍රතිවිරුද්ධයි. ඒ නිසා සමීකරණ දෙක එකතු කළාම y නැති වෙනවා. x හොයාගෙන, එය පළමු සමීකරණයට ආදේශ කරලා (substitute) y හොයන්න.`,
      traps: [
        t(`x = ${y},\\; y = ${x}`, 'The two values are swapped.'),
        t(`x = ${x},\\; y = ${y + b}`, 'Check the substitution step for y.'),
        t(`x = ${x + 1},\\; y = ${y}`, 'Put it back into both equations. It does not fit.'),
      ],
    };
  },
  (r) => {
    const y = int(r, 2, 5);
    const x = y + int(r, 1, 3);
    const k = int(r, 2, 3);
    const p = x + y;
    const q = k * x + (k + 1) * y;
    return {
      text: `Solve $x + y = ${p}$ and $${k}x + ${k + 1}y = ${q}$.`,
      mode: 'pair',
      statement: `x + y = ${p}; ${k}x + ${k + 1}y = ${q}`,
      answer: `x = ${x}, y = ${y}`,
      answerTex: `x = ${x},\\; y = ${y}`,
      steps: [
        { text: `Multiply the first equation by ${k} so the x terms match.`, tex: `${k}x + ${k}y = ${k * p}` },
        { text: 'Take it away from the second equation.', tex: `y = ${y}` },
        { text: `Put $y = ${y}$ into $x + y = ${p}$.`, tex: `x = ${x}` },
      ],
      hints: [
        'The numbers in front of the letters do not match yet.',
        `Multiply every term of the first equation by ${k}, so the x terms are equal.`,
        `That gives $${k}x + ${k}y = ${k * p}$. Now subtract.`,
        `$y = ${y}$, and then $x = ${p} - ${y} = ${x}$.`,
      ],
      methods: [
        m(`Multiply the first equation by ${k}, then subtract`, true, 'The x terms become equal and cancel.'),
        m('Subtract the equations as they are', false, 'Both letters are still there afterwards.'),
        m(`Multiply only the left side by ${k}`, false, 'The right side must be multiplied too.'),
      ],
      explanationSi: `පළමු සමීකරණයේ සියලු පද ${k} න් ගුණ කරන්න. එතකොට x පද සමාන වෙනවා. දෙවෙනි සමීකරණයෙන් එය අඩු කළාම y ලැබෙනවා. ඊට පස්සේ x + y = ${p} ට ආදේශ කරලා x හොයන්න.`,
      traps: [
        t(`x = ${y},\\; y = ${x}`, 'The two values are swapped.'),
        t(`x = ${p - (q - p)},\\; y = ${q - p}`, `The right side was not multiplied by ${k}.`),
        t(`x = ${x + 1},\\; y = ${y - 1}`, 'It fits the first equation but not the second.'),
      ],
    };
  },
];

const TEX_OP = { '<': '<', '>': '>', '<=': '\\le', '>=': '\\ge' } as const;
const TURNED = { '<': '>', '>': '<', '<=': '>=', '>=': '<=' } as const;

const inequalities: Maker[] = [
  (r) => {
    const a = int(r, 2, 5);
    const b = int(r, 1, 9);
    const x = int(r, 1, 7);
    const c = a * x + b;
    const op = pick(r, ['<', '>', '<=', '>='] as const);
    const T = TEX_OP[op];
    return {
      text: `Solve $${a}x + ${b} ${T} ${c}$.`,
      mode: 'inequality',
      statement: `${a}x + ${b} ${op} ${c}`,
      answer: `x ${op} ${x}`,
      answerTex: `x ${T} ${x}`,
      steps: [
        { text: `Take ${b} from both sides.`, tex: `${a}x ${T} ${c - b}` },
        { text: `Divide by ${a}. It is positive, so the sign stays the same.`, tex: `x ${T} ${x}` },
      ],
      hints: [
        'Treat it like an equation at first.',
        'Do the same to both sides. Only a negative multiply or divide turns the sign.',
        `Subtract ${b}: $${a}x ${T} ${c - b}$.`,
        `Divide by ${a}: $x ${T} ${x}$.`,
      ],
      methods: [
        m('Undo each step on both sides and keep the sign', true, `${a} is positive, so the sign does not turn.`),
        m('Turn the sign round when you subtract', false, 'Subtracting never turns the sign.'),
        m('Change the sign to = and leave the answer as one number', false, 'The answer is a range of numbers.'),
      ],
      explanationSi: `සමීකරණයක් වගේම විසඳන්න. දෙපැත්තෙන්ම ${b} අඩු කරලා ${a} න් බෙදන්න. ${a} ධන සංඛ්‍යාවක් නිසා ලකුණ එහෙමම තියෙනවා.`,
      traps: [
        t(`x ${TEX_OP[TURNED[op]]} ${x}`, 'The sign should not turn. You divided by a positive number.'),
        t(`x ${T} ${numberTex((c + b) / a)}`, `${b} should be taken away.`),
        t(`x = ${x}`, 'The answer is a range, not one number.'),
      ],
    };
  },
  (r) => {
    const a = int(r, 2, 4);
    const x = pick(r, [-4, -3, -2, -1, 1, 2, 3, 4, 5]);
    const b = int(r, 3, 14);
    const c = b - a * x;
    const op = pick(r, ['<', '>'] as const);
    const turned = TURNED[op];
    return {
      text: `Solve $${b} - ${a}x ${op} ${c}$.`,
      mode: 'inequality',
      statement: `${b} - ${a}x ${op} ${c}`,
      answer: `x ${turned} ${x}`,
      answerTex: `x ${turned} ${x}`,
      steps: [
        { text: `Take ${b} from both sides.`, tex: `-${a}x ${op} ${c - b}` },
        { text: `Divide by $-${a}$. It is negative, so the sign turns round.`, tex: `x ${turned} ${x}` },
      ],
      hints: [
        'Check the sign in front of the x term.',
        'When you divide by a negative number, the inequality sign turns round.',
        `Subtract ${b}: $-${a}x ${op} ${c - b}$.`,
        `Divide by $-${a}$ and turn the sign: $x ${turned} ${x}$.`,
      ],
      methods: [
        m(`Subtract ${b}, divide by −${a}, and turn the sign`, true, 'Dividing by a negative swaps which side is bigger.'),
        m(`Subtract ${b}, divide by −${a}, and keep the sign`, false, 'Test it: $2 < 3$ but $-2 > -3$.'),
        m(`Ignore the minus and divide by ${a}`, false, 'The minus belongs to the x term.'),
      ],
      explanationSi: `දෙපැත්තෙන්ම ${b} අඩු කළාම −${a}x ඉතිරි වෙනවා. දැන් −${a} න් බෙදන්න. ඍණ සංඛ්‍යාවකින් බෙදන නිසා අසමානතා ලකුණ අනිත් පැත්තට හැරෙනවා.`,
      traps: [
        t(`x ${op} ${x}`, 'You divided by a negative number, so the sign must turn.'),
        t(`x ${turned} ${-x}`, 'Check the sign of the number.'),
        t(`x ${op} ${-x}`, 'The minus in front of the x term was lost.'),
      ],
    };
  },
];

const SUBJECTS = [
  {
    name: 'the area of a triangle', tex: 'A = \\frac{bh}{2}', letter: 'h', end: '2*A/b', undo: 'Multiply both sides by 2.', then: '2A = bh',
    traps: [t('\\frac{A}{2b}', 'Dividing by 2 is undone by multiplying by 2.'), t('2A - b', 'b multiplies h, so divide by b.'), t('\\frac{b}{2A}', 'The fraction is upside down.')],
  },
  {
    name: 'speed', tex: 's = \\frac{d}{t}', letter: 'd', end: 's*t', undo: 'Multiply both sides by t.', then: 's \\times t = d',
    traps: [t('\\frac{s}{t}', 'Dividing by t is undone by multiplying by t.'), t('\\frac{t}{s}', 'Multiply both sides by t.'), t('s + t', 'd is divided by t, so multiply.')],
  },
  {
    name: 'the perimeter of a rectangle', tex: 'P = 2(l + w)', letter: 'l', end: 'P/2 - w', undo: 'Divide both sides by 2.', then: '\\frac{P}{2} = l + w',
    traps: [t('\\frac{P - w}{2}', 'Divide the whole of P by 2 first, then subtract w.'), t('P - 2w', 'The 2 in front of the bracket also multiplies l.'), t('\\frac{P}{2} + w', 'w was added, so subtract it.')],
  },
  {
    name: 'a straight line', tex: 'y = mx + c', letter: 'x', end: '(y - c)/m', undo: 'Subtract c from both sides.', then: 'y - c = mx',
    traps: [t('\\frac{y}{m} - c', 'Subtract c first, before dividing.'), t('\\frac{y + c}{m}', 'c was added, so subtract it.'), t('m(y - c)', 'm multiplies x, so divide by m.')],
  },
] as const;

const formulae: Maker[] = [
  (r) => {
    const f = pick(r, SUBJECTS);
    const value = exact(f.end);
    return {
      text: `The formula for ${f.name} is $${f.tex}$. Make $${f.letter}$ the subject.`,
      mode: 'expression',
      statement: f.tex,
      answer: rationalText(value),
      answerTex: `${f.letter} = ${rationalTex(value)}`,
      steps: [
        { text: `“Make ${f.letter} the subject” means get ${f.letter} alone on one side.` },
        { text: f.undo, tex: f.then },
        { text: `Undo what is left around ${f.letter}.`, tex: `${f.letter} = ${rationalTex(value)}` },
      ],
      hints: [
        `Which letter should end up alone? Circle it: ${f.letter}.`,
        `List what happens to ${f.letter} in the formula, then undo it in reverse order.`,
        `${f.undo} You get $${f.then}$.`,
        `$${f.letter} = ${rationalTex(value)}$`,
      ],
      methods: [
        m(`Undo the steps around ${f.letter} in reverse order`, true, 'Same idea as solving an equation, with letters.'),
        m(`Swap ${f.letter} with the letter on the left`, false, 'Swapping letters changes what the formula says.'),
        m('Put numbers in for every letter', false, 'The question asks for a formula, not a number.'),
      ],
      explanationSi: `“subject” කියන්නේ සූත්‍රයේ එක පැත්තක තනියම තියෙන අකුරයි. ${f.letter} තනි කරගන්න, ${f.letter} ට කරලා තියෙන දේවල් ප්‍රතිලෝම පිළිවෙළට දෙපැත්තටම කරන්න.`,
      traps: f.traps.map((x) => t(`${f.letter} = ${x.text}`, x.why)),
    };
  },
  (r) => {
    const b = 2 * int(r, 2, 8);
    const h = int(r, 3, 12);
    const A = (b * h) / 2;
    return {
      text: `Use $A = \\frac{bh}{2}$ to find $h$ when $A = ${A}$ and $b = ${b}$.`,
      mode: 'value',
      statement: `${A} = ${b}h/2`,
      answer: String(h),
      answerTex: `h = ${h}`,
      steps: [
        { text: 'Put the numbers you know into the formula.', tex: `${A} = \\frac{${b}h}{2}` },
        { text: 'Work out the number in front of h.', tex: `${A} = ${b / 2}h` },
        { text: `Divide by ${b / 2}.`, tex: `h = ${h}` },
      ],
      hints: [
        'Which letters do you already have numbers for?',
        'Substitute the numbers first, then solve like an equation.',
        `$${A} = \\frac{${b}h}{2}$, which is $${A} = ${b / 2}h$.`,
        `$h = ${A} \\div ${b / 2} = ${h}$`,
      ],
      methods: [
        m('Substitute the numbers, then solve for h', true, 'Only one unknown is left.'),
        m('Multiply A by b', false, 'b multiplies h in the formula, so it has to be divided out.'),
        m('Halve A and stop', false, 'b has not been used.'),
      ],
      explanationSi: `දන්න අගයන් සූත්‍රයට ආදේශ කරන්න (substitute): ${A} = ${b}h ÷ 2. එතකොට නොදන්නේ h විතරයි. දැන් සමීකරණයක් වගේ විසඳන්න.`,
      traps: [
        t(`h = ${numberTex(A / b)}`, 'The 2 was left out.'),
        t(`h = ${A * b}`, 'Divide by b instead of multiplying.'),
        t(`h = ${numberTex(A / 2) === String(h) ? A : numberTex(A / 2)}`, 'b still has to be divided out.'),
      ],
    };
  },
];

const graphs: Maker[] = [
  (r) => {
    const g = pick(r, [-3, -2, 2, 3, 4]);
    const x1 = int(r, -2, 2);
    const run = int(r, 2, 4);
    const y1 = int(r, -3, 5);
    const [x2, y2] = [x1 + run, y1 + g * run];
    const minus = (n: number) => (n < 0 ? `(${n})` : String(n));
    return {
      text: `A line goes through $(${x1}, ${y1})$ and $(${x2}, ${y2})$. Find its gradient.`,
      mode: 'value',
      statement: `(${y2} - ${minus(y1)})/(${x2} - ${minus(x1)})`,
      answer: String(g),
      answerTex: String(g),
      steps: [
        { text: 'Find how far y changes.', tex: `${y2} - ${minus(y1)} = ${y2 - y1}` },
        { text: 'Find how far x changes, in the same order.', tex: `${x2} - ${minus(x1)} = ${run}` },
        { text: 'Divide the change in y by the change in x.', tex: `\\frac{${y2 - y1}}{${run}} = ${g}` },
      ],
      hints: [
        'Gradient tells you how steep the line is. What two changes do you need?',
        'Gradient = change in y ÷ change in x.',
        `Change in y is $${y2} - ${minus(y1)} = ${y2 - y1}$.`,
        `$\\frac{${y2 - y1}}{${run}} = ${g}$`,
      ],
      methods: [
        m('Change in y divided by change in x', true, 'It says how much y moves for each 1 step in x.'),
        m('Change in x divided by change in y', false, 'That is upside down.'),
        m('Add the coordinates', false, 'Gradient compares changes, so you subtract.'),
      ],
      explanationSi: `අනුක්‍රමණය (gradient) = y හි වෙනස ÷ x හි වෙනස. ලක්ෂ්‍ය දෙක එකම පිළිවෙළට අඩු කරන්න: ${y2 - y1} ÷ ${run} = ${g}.`,
      traps: [
        t(numberTex(run / (y2 - y1)), 'It is upside down. Change in y goes on top.'),
        t(String(-g), 'Subtract in the same order for x and y.'),
        t(String(y2 - y1), 'Still to do: divide by the change in x.'),
      ],
    };
  },
  (r) => {
    const g = pick(r, [-3, -2, 2, 3, 5]);
    const c = pick(r, [-6, -5, -4, -2, -1, 1, 3, 4, 5, 6]);
    const x = int(r, 2, 6);
    const y = g * x + c;
    return {
      text: `The point $(a, ${y})$ is on the line $y = ${g}x ${signed(c)}$. Find $a$.`,
      mode: 'value',
      statement: `${y} = ${g}a ${signed(c)}`,
      answer: String(x),
      answerTex: `a = ${x}`,
      steps: [
        { text: `The point is on the line, so put $y = ${y}$ and $x = a$ into the equation.`, tex: `${y} = ${g}a ${signed(c)}` },
        { text: `${c > 0 ? `Take ${c} from` : `Add ${-c} to`} both sides.`, tex: `${g}a = ${y - c}` },
        { text: `Divide by $${g}$.`, tex: `a = ${x}` },
      ],
      hints: [
        'In a point, which number is x and which is y?',
        'A point on a line makes the equation true. Substitute it.',
        `$${y} = ${g}a ${signed(c)}$`,
        `$${g}a = ${y - c}$, so $a = ${x}$.`,
      ],
      methods: [
        m(`Put $y = ${y}$ into the equation and solve`, true, 'The point must fit the line.'),
        m(`Put $x = ${y}$ into the equation`, false, 'The second number in a point is y.'),
        m('Use the gradient only', false, 'The number on the end moves the line, so it matters.'),
      ],
      explanationSi: `ලක්ෂ්‍යයේ (point) පළමු අගය x, දෙවෙනි අගය y. ලක්ෂ්‍යය රේඛාව මත නිසා y = ${y} සමීකරණයට ආදේශ කරලා a හොයන්න.`,
      traps: [
        t(`a = ${g * y + c}`, `${y} is the y value, not x.`),
        t(`a = ${numberTex((y + c) / g)}`, 'Check the sign when you move the number.'),
        t(`a = ${y - c}`, `Still to do: divide by ${g}.`),
      ],
    };
  },
];

const statistics: Maker[] = [
  (r) => {
    const mean = int(r, 6, 12);
    const spread = pick(r, [[-4, -3, -2, 3, 6], [-3, -2, 1, 2, 2], [-5, -1, 1, 1, 4], [-4, -2, -1, 1, 6]] as const);
    const sorted = spread.map((d) => mean + d);
    const list = shuffled(r, sorted);
    const total = mean * 5;
    const range = sorted[4] - sorted[0];
    return {
      text: `Find the mean of $${list.join(',\\ ')}$.`,
      mode: 'value',
      statement: `(${list.join(' + ')})/5`,
      answer: String(mean),
      answerTex: String(mean),
      steps: [
        { text: 'Add all the values.', tex: `${list.join(' + ')} = ${total}` },
        { text: 'Divide by how many there are, which is 5.', tex: `\\frac{${total}}{5} = ${mean}` },
      ],
      hints: [
        'The mean shares the total equally between all the values.',
        'Mean = total ÷ how many values.',
        `The total is ${total}.`,
        `$${total} \\div 5 = ${mean}$`,
      ],
      methods: [
        m('Add them all, then divide by how many', true, 'That shares the total equally.'),
        m('Put them in order and take the middle one', false, 'That is the median.'),
        m('Take the smallest from the biggest', false, 'That is the range.'),
      ],
      explanationSi: `මධ්‍යන්‍යය (mean) = සියලු අගයන්ගේ එකතුව ÷ අගයන් ගණන. එකතුව ${total}, අගයන් 5 යි. ඒ නිසා ${total} ÷ 5 = ${mean}.`,
      traps: [
        t(String(sorted[2]), 'This is the median, the middle value.'),
        t(String(range === mean || range === sorted[2] ? total - 5 : range), 'Add every value, then divide by 5.'),
        t(String(total), 'Still to do: divide by 5.'),
      ],
    };
  },
  (r) => {
    const mean = int(r, 7, 12);
    const known = [mean - 3, mean + int(r, 0, 1), mean + 4];
    const sum = known.reduce((a, b) => a + b, 0);
    const x = mean * 4 - sum;
    return {
      text: `The mean of $${known.join(',\\ ')}$ and $x$ is $${mean}$. Find $x$.`,
      mode: 'value',
      statement: `(${known.join(' + ')} + x)/4 = ${mean}`,
      answer: String(x),
      answerTex: `x = ${x}`,
      steps: [
        { text: `Four values with a mean of ${mean} add up to 4 × ${mean}.`, tex: `4 \\times ${mean} = ${mean * 4}` },
        { text: 'Add the values you know.', tex: `${known.join(' + ')} = ${sum}` },
        { text: 'The rest is x.', tex: `x = ${mean * 4} - ${sum} = ${x}` },
      ],
      hints: [
        'If you know the mean and how many values, what else do you know?',
        'Total = mean × how many values.',
        `The total must be $4 \\times ${mean} = ${mean * 4}$.`,
        `$x = ${mean * 4} - ${sum} = ${x}$`,
      ],
      methods: [
        m('Find the total from the mean, then subtract the known values', true, 'What is left over is x.'),
        m('Find the mean of the three known values', false, 'x is part of the mean, so it cannot be left out.'),
        m(`Subtract the known values from ${mean}`, false, `${mean} is the mean, not the total.`),
      ],
      explanationSi: `මධ්‍යන්‍යය ${mean} සහ අගයන් 4 ක් නිසා එකතුව ${mean * 4} විය යුතුයි. දන්න අගයන් එකතු කරලා ඒකෙන් අඩු කළාම x ලැබෙනවා.`,
      traps: [
        t(`x = ${mean}`, 'x does not have to equal the mean.'),
        t(`x = ${mean * 3 - sum}`, 'There are 4 values, counting x.'),
        t(`x = ${mean * 4}`, 'This is the total of all four.'),
      ],
    };
  },
];

const wordProblems: Maker[] = [
  (r) => {
    const pen = 10 * int(r, 3, 6);
    const book = 20 * int(r, 5, 9);
    const [a, b] = [int(r, 2, 4), int(r, 1, 3)];
    const c = 2;
    const t1 = a * pen + b * book;
    const t2 = (a + c) * pen + b * book;
    const name = pick(r, ['Dilini', 'Kasun', 'Fathima', 'Tharindu']);
    const books = b === 1 ? '1 book' : `${b} books`;
    const [e1, e2] = [`${a}p + ${co(b)}b = ${t1}`, `${a + c}p + ${co(b)}b = ${t2}`];
    return {
      text: `${name} is at the school shop. ${a} pens and ${books} cost Rs. ${t1}. ${a + c} pens and ${books} cost Rs. ${t2}. Find the price of one pen and one book.`,
      mode: 'pair',
      statement: `${e1}; ${e2}`,
      answer: `p = ${pen}, b = ${book}`,
      answerTex: `p = ${pen},\\; b = ${book}`,
      steps: [
        { text: 'Let p be the price of a pen and b the price of a book, in rupees.' },
        { text: 'Turn each sentence into an equation.', tex: `${e1},\\quad ${e2}` },
        { text: 'The book terms are the same, so subtract the equations.', tex: `${c}p = ${t2 - t1}` },
        { text: 'Solve for p.', tex: `p = ${pen}` },
        { text: 'Put p back into the first equation.', tex: `b = ${book}` },
      ],
      hints: [
        'Two things are unknown: the price of a pen and the price of a book.',
        'These are simultaneous equations. Choose a letter for each price.',
        `The first sentence is $${e1}$.`,
        `Subtracting gives $${c}p = ${t2 - t1}$, so $p = ${pen}$ and $b = ${book}$.`,
      ],
      chips: [
        { text: `${name} is at the school shop.`, role: 'context' },
        { text: `${a} pens and ${books} cost Rs. ${t1}.`, role: 'given', maths: e1 },
        { text: `${a + c} pens and ${books} cost Rs. ${t2}.`, role: 'given', maths: e2 },
        { text: 'Find the price of one pen and one book.', role: 'asked', maths: 'p and b' },
      ],
      variables: [
        { symbol: 'p', meaning: 'price of one pen, in rupees' },
        { symbol: 'b', meaning: 'price of one book, in rupees' },
      ],
      equations: [e1, e2],
      methods: [
        m('Write two equations and subtract them', true, 'The books are the same in both, so they cancel.'),
        m(`Divide Rs. ${t1} by ${a + b}`, false, 'Pens and books do not cost the same.'),
        m('Add the two totals', false, 'That gives one bigger bill with two unknowns still in it.'),
      ],
      explanationSi: `පෑනක මිල p, පොතක මිල b කියලා ගන්න. වාක්‍ය දෙකෙන් සමීකරණ දෙකක් හදන්න. පොත් ගණන සමාන නිසා, එකකින් එකක් අඩු කළාම p ලැබෙනවා. ඊට පස්සේ b හොයන්න.`,
      traps: [
        t(`p = ${t2 - t1},\\; b = ${showNumber((t1 - a * (t2 - t1)) / b)}`, `The difference is the price of ${c} pens.`),
        t(`p = ${book},\\; b = ${pen}`, 'The two prices are swapped.'),
        t(`p = ${pen},\\; b = ${t1 - pen}`, `There are ${a} pens in the first sentence, not one.`),
      ],
    };
  },
  (r) => {
    const w = int(r, 4, 14);
    const k = int(r, 2, 9);
    const P = 2 * (w + w + k);
    return {
      text: `A classroom is ${k} m longer than it is wide. Its perimeter is ${P} m. Find the width.`,
      mode: 'value',
      statement: `2(w + w + ${k}) = ${P}`,
      answer: String(w),
      answerTex: `w = ${w}\\text{ m}`,
      steps: [
        { text: 'Let the width be w metres.' },
        { text: `The length is ${k} m more than the width.`, tex: `\\text{length} = w + ${k}` },
        { text: 'Perimeter is twice the length plus the width.', tex: `2(w + w + ${k}) = ${P}` },
        { text: 'Solve it.', tex: `4w + ${2 * k} = ${P},\\quad w = ${w}` },
      ],
      hints: [
        'Draw the rectangle and write w on the short side.',
        'Perimeter means all the way round: $P = 2(l + w)$.',
        `The length is $w + ${k}$, so $2(w + w + ${k}) = ${P}$.`,
        `$4w + ${2 * k} = ${P}$, so $w = ${w}$ m.`,
      ],
      chips: [
        { text: `A classroom is ${k} m longer than it is wide.`, role: 'given', maths: `w + ${k}` },
        { text: `Its perimeter is ${P} m.`, role: 'given', maths: `= ${P}` },
        { text: 'Find the width.', role: 'asked', maths: 'w' },
      ],
      variables: [{ symbol: 'w', meaning: 'width of the classroom, in metres' }],
      equations: [`2(w + w + ${k}) = ${P}`],
      methods: [
        m('Write the length using w, then use the perimeter', true, 'Only one letter is needed.'),
        m(`Divide ${P} by 4`, false, 'That only works for a square.'),
        m(`Subtract ${k} from ${P}`, false, `There are two long sides, so ${k} appears twice.`),
      ],
      explanationSi: `පළල w කියලා ගන්න. එතකොට දිග w + ${k}. පරිමිතිය (perimeter) කියන්නේ වටේම දුරයි: 2(දිග + පළල) = ${P}. දැන් සමීකරණය විසඳන්න.`,
      traps: [
        t(`w = ${numberTex(P / 4)}\\text{ m}`, 'The sides are not all equal.'),
        t(`w = ${numberTex((P - k) / 4)}\\text{ m}`, `The extra ${k} m is on two sides.`),
        t(`w = ${w + k}\\text{ m}`, 'This is the length. The question asks for the width.'),
      ],
    };
  },
  (r) => {
    const first = 20 * int(r, 5, 7);
    const per = 10 * int(r, 7, 11);
    const km = int(r, 3, 9);
    const fare = first + per * km;
    return {
      text: `A three-wheeler charges Rs. ${first} to start and Rs. ${per} for every kilometre. Amali paid Rs. ${fare}. How many kilometres did she travel?`,
      mode: 'value',
      statement: `${first} + ${per}k = ${fare}`,
      answer: String(km),
      answerTex: `k = ${km}`,
      steps: [
        { text: 'Let k be the number of kilometres.' },
        { text: 'Fare = starting charge + charge for each kilometre.', tex: `${first} + ${per}k = ${fare}` },
        { text: 'Take away the starting charge.', tex: `${per}k = ${fare - first}` },
        { text: `Divide by ${per}.`, tex: `k = ${km}` },
      ],
      hints: [
        'Some of the money is paid even before the ride begins. How much?',
        'This is a linear equation: fixed part + part that grows = total.',
        `$${first} + ${per}k = ${fare}$`,
        `$${per}k = ${fare - first}$, so $k = ${km}$ km.`,
      ],
      chips: [
        { text: `A three-wheeler charges Rs. ${first} to start`, role: 'given', maths: String(first) },
        { text: `and Rs. ${per} for every kilometre.`, role: 'given', maths: `${per}k` },
        { text: `Amali paid Rs. ${fare}.`, role: 'given', maths: `= ${fare}` },
        { text: 'How many kilometres did she travel?', role: 'asked', maths: 'k' },
      ],
      variables: [{ symbol: 'k', meaning: 'number of kilometres' }],
      equations: [`${first} + ${per}k = ${fare}`],
      methods: [
        m(`Subtract the starting charge, then divide by ${per}`, true, 'Only the rest of the money depends on distance.'),
        m(`Divide Rs. ${fare} by ${per}`, false, `Rs. ${first} was not for kilometres.`),
        m(`Divide Rs. ${fare} by Rs. ${first + per}`, false, 'The starting charge is paid once, not every kilometre.'),
      ],
      explanationSi: `ගමන ආරම්භයට Rs. ${first} ක් ස්ථිර මුදලක් තියෙනවා. ඉතිරි මුදල කිලෝමීටරයකට Rs. ${per} බැගින්. ඒ නිසා ${first} + ${per}k = ${fare}. මුලින්ම ${first} අඩු කරලා ඊට පස්සේ ${per} න් බෙදන්න.`,
      traps: [
        t(`k = ${numberTex(fare / per)}`, 'The starting charge was not taken away.'),
        t(`k = ${km - 1}`, 'Check: does the total come to the fare?'),
        t(`k = ${numberTex((fare + first) / per)}`, 'The starting charge should be subtracted.'),
      ],
    };
  },
  (r) => {
    const x = int(r, 9, 16);
    const k = 2 * int(r, 1, 3);
    const S = 2 * x + k;
    const [a, b] = pick(r, [['Nimal', 'his sister'], ['Sanduni', 'her brother'], ['Ravi', 'his cousin']] as const);
    return {
      text: `${a} is ${k} years older than ${b}. Their ages add up to ${S}. How old is ${b}?`,
      mode: 'value',
      statement: `a + a + ${k} = ${S}`,
      answer: String(x),
      answerTex: `a = ${x}`,
      steps: [
        { text: `Let a be the age of ${b}.` },
        { text: `${a} is ${k} years older.`, tex: `\\text{${a}} = a + ${k}` },
        { text: 'Add the two ages.', tex: `a + a + ${k} = ${S}` },
        { text: 'Solve it.', tex: `2a = ${S - k},\\quad a = ${x}` },
      ],
      hints: [
        'Who is younger? Use a letter for that age.',
        `If ${b} is a years old, ${a} is $a + ${k}$.`,
        `$a + a + ${k} = ${S}$`,
        `$2a = ${S - k}$, so $a = ${x}$.`,
      ],
      chips: [
        { text: `${a} is ${k} years older than ${b}.`, role: 'given', maths: `a + ${k}` },
        { text: `Their ages add up to ${S}.`, role: 'given', maths: `= ${S}` },
        { text: `How old is ${b}?`, role: 'asked', maths: 'a' },
      ],
      variables: [{ symbol: 'a', meaning: `age of ${b}, in years` }],
      equations: [`a + a + ${k} = ${S}`],
      methods: [
        m('Write both ages using one letter and add them', true, 'One equation, one unknown.'),
        m(`Halve ${S}`, false, 'The ages are not equal.'),
        m(`Subtract ${k} from ${S} and stop`, false, 'That is two equal ages together. It still has to be halved.'),
      ],
      explanationSi: `අඩු වයස a කියලා ගන්න. අනිත් කෙනා a + ${k}. දෙකේ එකතුව ${S}. ඒ නිසා 2a + ${k} = ${S}. දැන් a හොයන්න.`,
      traps: [
        t(`a = ${x + k}`, `This is the age of ${a}.`),
        t(`a = ${S / 2}`, 'The ages are not equal.'),
        t(`a = ${S - k}`, 'Still to do: halve it.'),
      ],
    };
  },
];

export type PracticeTopic = Exclude<TopicId, 'other'>;
const MAKERS: Record<PracticeTopic, Maker[]> = {
  'algebraic-fractions': algebraicFractions,
  'linear-equations': linearEquations,
  'simultaneous-equations': simultaneous,
  inequalities,
  formulae,
  graphs,
  statistics,
  'word-problems': wordProblems,
};
export const PRACTICE_TOPICS = Object.keys(MAKERS) as PracticeTopic[];
export const kindsOf = (topic: PracticeTopic) => MAKERS[topic].length;

const asTyped = (tex: string) => tex.replace(/\\text\{[^}]*\}/g, '').replace(/\\;/g, ' ');

/** Four different options, and none of the wrong ones is secretly right. */
function fair(d: Draft): boolean {
  const options = [d.answerTex, ...d.traps.map((x) => x.text)];
  return new Set(options).size === 4 && d.traps.every((x) => !checkAnswer(asTyped(x.text), d.mode, d.statement, d.answer)?.correct);
}

export function makeProblem(topic: TopicId, seed: number, kind?: number): Problem {
  const key = topic === 'other' ? 'linear-equations' : topic;
  const makers = MAKERS[key];
  const r = seeded(seed * 7919 + key.length * 104729);
  const maker = kind === undefined ? pick(r, makers) : makers[kind % makers.length];
  let draft = maker(r);
  for (let tries = 0; tries < 30 && !fair(draft); tries++) draft = maker(r);
  return {
    id: `${key}-${kind ?? 'x'}-${seed}`,
    topic: key,
    chips: [{ text: draft.text, role: 'given' }],
    variables: [],
    equations: draft.mode === 'expression' || !draft.statement.includes('=') ? [] : draft.statement.split(';').map((s) => s.trim()),
    ...draft,
  };
}

/** Four answer choices with the right one in a random place. */
export function choicesFor(p: Problem, seed: number) {
  const r = seeded(seed + 31);
  return shuffled(r, [{ text: p.answerTex, why: 'This is right.', correct: true }, ...p.traps.map((x) => ({ ...x, correct: false }))]);
}
