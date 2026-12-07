import type { Chip, Envelope, StartKitResult, TopicId } from '@/types';
import { TOPIC_NAMES } from '@/lib/config';
import { TOPICS, topicOfQuestion } from '@/lib/content/topics';
import { solveOut, statementTex } from '@/lib/math/diagnose';
import type { PracticeTopic } from '@/lib/math/generators';
import { findStatements, solvePair } from '@/lib/math-verify';
import { numberTex } from '@/lib/math/algebra';
import { builtInTranslate } from './translate';

type Method = { text: string; correct: boolean; why: string };
const m = (text: string, correct: boolean, why: string): Method => ({ text, correct, why });

const METHODS: Record<PracticeTopic, Method[]> = {
  'algebraic-fractions': [m('Make the bottoms the same, then work with the tops', true, 'Same-sized pieces can be counted together.'), m('Add the tops and add the bottoms', false, 'Test it: $\\frac12 + \\frac12$ would become $\\frac24$.'), m('Cross out letters that appear on top and bottom', false, 'You can only cancel something that multiplies the whole top.')],
  'linear-equations': [m('Undo each step on both sides until the letter is alone', true, 'The two sides stay equal the whole time.'), m('Try numbers until one works', false, 'It is slow, and it fails when the answer is a fraction.'), m('Add everything together', false, 'The equals sign separates two sides. They are not one sum.')],
  'simultaneous-equations': [m('Remove one letter by adding or subtracting the equations', true, 'One letter left means you can solve it.'), m('Solve each equation by itself', false, 'One equation with two letters has many answers.'), m('Add only the left sides', false, 'The right sides must be added too.')],
  inequalities: [m('Solve like an equation, and turn the sign if you divide by a negative', true, 'That keeps the true side true.'), m('Always turn the sign at the end', false, 'It only turns for a negative multiply or divide.'), m('Give one number as the answer', false, 'The answer is a range of numbers.')],
  formulae: [m('Undo the steps around the letter you want, in reverse order', true, 'It works exactly like an equation.'), m('Swap the two letters', false, 'That changes what the formula says.'), m('Choose numbers for the letters', false, 'Only do this if the question gives you numbers.')],
  graphs: [m('Use y = mx + c and the points you are given', true, 'Every point on the line fits the equation.'), m('Measure the picture with a ruler', false, 'Sketches are not drawn to scale.'), m('Add the coordinates', false, 'x and y measure different directions.')],
  statistics: [m('Decide which average is asked, then use its rule', true, 'Mean, median and mode each have a different rule.'), m('Always add and divide', false, 'That is only the mean.'), m('Pick the number that looks typical', false, 'You need a rule you can show.')],
  'word-problems': [m('Choose letters, turn each fact into maths, then solve', true, 'The story becomes an equation you know.'), m('Use every number in the order it appears', false, 'The order in the story is not the order of the maths.'), m('Look for a key word and pick one operation', false, 'Words like “more” can mean different things.')],
};
const ANY: Method[] = [m('Write what you know and what you want, then link them', true, 'Most questions open up after this.'), m('Start calculating straight away', false, 'You may work out something nobody asked for.'), m('Skip it', false, 'Writing one line often shows the next.')];

export function splitChips(text: string): Chip[] {
  const pieces = text
    .replace(/Rs\.\s*/g, 'Rs§')
    .split(/(?<=[.?!])\s+|,\s+(?=and |how|what|find)/i)
    .map((s) => s.replace(/Rs§/g, 'Rs. ').trim())
    .filter(Boolean);
  return pieces.map((piece): Chip => {
    if (/\?$|\b(find|how|what|which|calculate|work out|solve|simplify|expand|factorise|make)\b/i.test(piece)) return { text: piece, role: 'asked' };
    return { text: piece, role: /\d|\$/.test(piece) ? 'given' : 'context' };
  });
}

/** Nudge, idea, first step, full solution. */
export function hintsForQuestion(question: string, topic: TopicId): string[] | null {
  const statements = findStatements(question);
  if (!statements.length || topic === 'word-problems') {
    const told = builtInTranslate(question);
    if (!told.data.equations.length) return null;
    return ['What does the question ask you to find? Give it a letter.', `Turn each sentence into maths. ${told.data.variables.map((v) => `Let $${v.symbol}$ be the ${v.meaning}.`).join(' ')}`, `The first fact is $${told.data.equations[0]}$.`, told.data.steps.join('\n')];
  }
  const equations = statements.filter((s) => s.kind === 'equation');
  const pair = equations.length > 1 ? solvePair(equations[0], equations[1]) : null;
  const lines = pair ? [...equations.slice(0, 2).map((s) => `$${statementTex(s)}$`), `$${Object.entries(pair).map(([k, v]) => `${k} = ${numberTex(v)}`).join(',\\; ')}$`] : solveOut(statements[0]);
  if (!lines.length) return null;
  const info = topic === 'other' ? null : TOPICS[topic];
  const nudge: Partial<Record<TopicId, string>> = {
    'algebraic-fractions': 'Look at the bottoms. Are they the same?',
    'linear-equations': /\(/.test(question) ? 'There is a bracket. What does the number outside do to it?' : 'What is being done to the letter?',
    'simultaneous-equations': 'Do the numbers in front of one letter match?',
    inequalities: 'Will you divide by a positive or a negative number?',
    formulae: 'Which letter must end up alone?',
  };
  return [
    nudge[topic] ?? 'Say in one sentence what you must find.',
    info ? `The idea here: ${info.trap.rule.en}` : 'Do the same thing to both sides.',
    pair ? 'Add or subtract the two equations so that one letter disappears.' : `Your next line should be ${lines[0]}.`,
    lines.join('\n'),
  ];
}

export function builtInStartKit(question: string): Envelope<StartKitResult> {
  const topic = topicOfQuestion(question);
  const hints = hintsForQuestion(question, topic) ?? ['Say in one sentence what you must find.', 'Underline every number. Write what each one measures.', 'Choose a letter for the thing you are asked for, and write one fact using it.', 'The app cannot solve this one without an AI key. Ask your teacher, or add a key in Settings.'];
  const methods = topic === 'other' ? ANY : METHODS[topic];
  // Keep the right answer out of the same place every time.
  const turn = question.length % 3;
  return {
    engine: 'built-in',
    verification: { status: 'unchecked', detail: 'This gives a starting point, not an answer.' },
    data: {
      restatePrompt: 'What is the question asking you to find? Use your own words. Sinhala is fine.',
      chips: splitChips(question),
      topic: TOPIC_NAMES[topic].en,
      methods: [...methods.slice(turn), ...methods.slice(0, turn)],
      firstStepHint: hints[2],
      hints,
    },
  };
}
