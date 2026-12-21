import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkAnswer, substituteBack, verifyAnswer } from '../lib/math-verify.ts';
import { diagnose } from '../lib/math/diagnose.ts';
import { kindsOf, makeProblem, PRACTICE_TOPICS } from '../lib/math/generators.ts';
import { normalise } from '../lib/math/parse.ts';

test('reads the way students type', () => {
  assert.equal(normalise('3(x+1)²'), '3*(x+1)^2');
  assert.equal(normalise('2xy − 4'), '2x*y - 4');
  assert.equal(normalise('\\frac{x}{2} + 3').replace(/\s/g, ''), '((x)/(2))+3');
});

const cases: [string, string, string[], number | null, string][] = [
  ['moved term keeps its sign', 'Solve 2x + 3 = 11', ['2x = 14', 'x = 7'], 1, 'concept'],
  ['subtracts the coefficient', 'Solve 3x = 12', ['x = 9'], 1, 'concept'],
  ['only first term in bracket', 'Solve 3(x + 2) = 15', ['3x + 2 = 15', '3x = 13'], 1, 'concept'],
  ['minus outside a bracket', 'Solve 10 - 2(x - 3) = 4', ['10 - 2x - 6 = 4', '-2x = 0'], 1, 'careless'],
  ['forgets to multiply one term', 'Solve x/2 + 3 = 7', ['x + 3 = 14', 'x = 11'], 1, 'method'],
  ['slip in arithmetic', 'Solve 4x - 5 = 19', ['4x = 24', 'x = 8'], 2, 'calculation'],
  ['adds tops and bottoms', 'Simplify x/2 + x/3', ['= 2x/5'], 1, 'concept'],
  ['tops not scaled', 'Simplify x/2 + x/3', ['= 2x/6', '= x/3'], 1, 'method'],
  ['minus in front of a fraction', 'Simplify x/2 - (x - 1)/3', ['= (3x - 2x - 2)/6'], 1, 'careless'],
  ['cancels a term', 'Simplify (x + 4)/4', ['= x'], 1, 'concept'],
  ['squares each term', 'Expand (x + 3)^2', ['= x^2 + 9'], 1, 'concept'],
  ['does not turn the sign', 'Solve 5 - 2x < 9', ['-2x < 4', 'x < -2'], 2, 'concept'],
  ['all right', 'Solve 2x + 3 = 11', ['2x = 8', 'x = 4'], null, 'other'],
  ['pair of equations', 'Solve 2x + y = 7 and x - y = 2', ['3x = 9', 'x = 3', 'y = 2'], 3, 'method'],
];
for (const [name, question, lines, step, type] of cases)
  test(`mistake doctor: ${name}`, () => {
    const d = diagnose(question, lines);
    assert.ok(d);
    assert.equal(d.firstErrorStep, step);
    assert.equal(d.errorType, type);
    assert.ok(d.explanation.split(/(?<=[.?!])\s/).length <= 4);
    if (step) assert.match(d.fix, /^Go back to \$/);
  });

test('a right but unfinished answer is not called finished', () => {
  assert.equal(diagnose('Solve 2x + 3 = 11', ['2x = 8'])?.finished, false);
  assert.equal(diagnose('Simplify x/2 + x/3', ['= 3x/6 + 2x/6', '= 5x/6'])?.finished, true);
  assert.equal(diagnose('Solve 2x + 3 = 11', ['I am stuck here']), null);
});

test('every practice question passes its own check, and no trap does', () => {
  for (const topic of PRACTICE_TOPICS)
    for (let kind = 0; kind < kindsOf(topic); kind++)
      for (let seed = 1; seed <= 80; seed++) {
        const p = makeProblem(topic, seed, kind);
        const where = `${p.id}: ${p.text}`;
        assert.equal(checkAnswer(p.answer, p.mode, p.statement, p.answer)?.correct, true, where);
        const options = new Set([p.answerTex, ...p.traps.map((x) => x.text)]);
        assert.equal(options.size, 4, `${where} repeats an option: ${[...options].join(' | ')}`);
        for (const trap of p.traps) {
          const plain = trap.text.replace(/\\text\{[^}]*\}/g, '').replace(/\\;/g, ' ');
          assert.notEqual(checkAnswer(plain, p.mode, p.statement, p.answer)?.correct, true, `${where} trap ${trap.text}`);
        }
        assert.ok(!/undefined|NaN|Infinity|\+ -|\b1x\b/.test(JSON.stringify(p)), where);
        assert.equal(p.methods.filter((x) => x.correct).length, 1);
        if (p.mode === 'value' || p.mode === 'pair')
          for (const back of substituteBack(p.statement, p.answer)) assert.ok(back.equal, `${where} ${JSON.stringify(back)}`);
      }
});

test('verification badge', () => {
  assert.equal(verifyAnswer('Solve 2x + 3 = 11', 'x = 4').status, 'verified');
  assert.equal(verifyAnswer('Solve 2x + 3 = 11', 'x = 5').status, 'check');
  assert.equal(verifyAnswer('Simplify $\\frac{x}{2} + \\frac{x}{3}$', '5x/6').status, 'verified');
  assert.equal(verifyAnswer('Solve x^2 = 9', 'x = 3 or x = -3').status, 'verified');
  assert.equal(verifyAnswer('Solve 2x + y = 7 and x - y = 2', 'x = 3, y = 1').status, 'verified');
  assert.equal(verifyAnswer('Why do leaves look green?', 'chlorophyll').status, 'unchecked');
});

test('the answer check only judges questions it understands', () => {
  const status = (q: string, a: string) => verifyAnswer(q, a).status;
  assert.equal(status('Solve $2x = 8$', 'x = 5'), 'check');
  assert.equal(status('Solve $2x = 8$', '4'), 'verified');
  assert.equal(status('Find x: 2x + 3 = 11', 'x = 4'), 'verified');
  assert.equal(status('2x + 3 = 11', 'x = 7'), 'check');
  assert.equal(status('Factorise $x^2 + 5x + 6$', '(x+2)(x+3)'), 'verified');
  for (const [q, a] of [['If $x = 3$, find $2x + 1$', '7'], ['How many terms does $3x + 2y - 1$ have?', '3'], ['What is the coefficient of x in $5x + 2$?', '5'], ['Make $r$ the subject of $C = 2r$', 'r = C/2'], ['Which line is steeper, $y = 2x$ or $y = 5x$?', 'y = 5x']])
    assert.equal(status(q, a), 'unchecked', q);
});

test('the doctor never blames a line it could not compare with the question', () => {
  const words = diagnose('My friend says two x plus three is eleven. Solve it for x.', ['2x = 14', 'x = 7'])!;
  assert.equal(words.firstErrorStep, null);
  assert.match(words.explanation, /could not read the question/);
  const slip = diagnose('Kamal thinks of a number.', ['2x + 3 = 11', '2x = 14'])!;
  assert.equal(slip.firstErrorStep, 2);
  assert.equal(diagnose('Kamal thinks of a number.', ['twice a number', 'the answer']), null);
  assert.equal(diagnose('Solve 2x + 3 = 11', ['2x = 8', 'so x = 4 cm'])!.finished, true);
  assert.equal(diagnose('Solve 2x + 3 = 11', ['take away three', '2x = 14'])!.firstErrorStep, 2);
});
