import type { BoardShape, InteractiveKind, TopicId } from '@/types';
import type { PracticeTopic } from '@/lib/math/generators';

interface Line {
  en: string;
  si: string;
}
export interface TopicLesson {
  words: RegExp;
  /** The question the first page answers. */
  hook: string;
  idea: Line;
  why: Line;
  real: Line;
  formulaIds: string[];
  trap: { wrong: string; right: string; student: Line; test: Line; rule: Line };
  board: { say: Line; shapes: BoardShape[] }[];
  play: { kind: InteractiveKind; challenge: string; tip: string; moves: { say: Line; state: Record<string, number | string> }[] };
  multi: { prompt: string; right: string[]; wrong: { tex: string; why: string }[]; explain: string };
}
const l = (en: string, si: string): Line => ({ en, si });

export const TOPICS: Record<PracticeTopic, TopicLesson> = {
  'algebraic-fractions': {
    words: /\bfractions?\b|denominator|numerator|වීජීය භාග|භාග/i,
    hook: 'Why can’t we add the bottoms?',
    idea: l('An algebraic fraction is a fraction with letters in it. The rules are the same as for number fractions: make the bottoms match, then work with the tops.', 'වීජීය භාගයක් කියන්නේ අකුරු තියෙන භාගයක්. නීති සාමාන්‍ය භාග වගේමයි: හරයන් සමාන කරගෙන, ඊට පස්සේ ලව එක්ක වැඩ කරන්න.'),
    why: l('Halves and thirds are different-sized pieces. Cut both into sixths and every piece is the same size, so you can count them together.', 'භාග දෙකේ කෑලි ප්‍රමාණයෙන් වෙනස්. දෙකම හයෙන් පංගු වලට කැපුවාම කෑලි සමානයි, ඒ නිසා එකට ගණන් කරන්න පුළුවන්.'),
    real: l('Half a roti and a third of a roti is not two fifths. It is almost a whole roti.', 'රොටියකින් භාගයකුයි තුනෙන් එකකුයි කියන්නේ පහෙන් දෙකක් නෙවෙයි. සම්පූර්ණ රොටියකට ළඟයි.'),
    formulaIds: ['common-denominator', 'cancel-factor'],
    trap: {
      wrong: '\\frac{x}{2} + \\frac{x}{3} = \\frac{2x}{5}',
      right: '\\frac{x}{2} + \\frac{x}{3} = \\frac{3x + 2x}{6} = \\frac{5x}{6}',
      student: l('Easy. Top plus top is 2x. Bottom plus bottom is 5. Done before lunch.', 'ලේසියි. උඩ එකතු කළාම 2x, යට එකතු කළාම 5. ඉවරයි!'),
      test: l('Let me test it with x = 6. Six over two is 3 and six over three is 2, so the answer must be 5. Sahan’s answer gives 12 over 5, which is 2.4.', 'x = 6 දාලා බලමු. 6 ÷ 2 = 3, 6 ÷ 3 = 2, එකතුව 5. සහන්ගේ පිළිතුර 12 ÷ 5 = 2.4. වැරදියි.'),
      rule: l('Never add the bottoms. The bottom only tells you the size of the piece.', 'හරයන් කවදාවත් එකතු කරන්න එපා. හරය කියන්නේ කෑල්ලේ ප්‍රමාණය විතරයි.'),
    },
    board: [
      { say: l('Here is a bar cut in halves. One half is coloured.', 'මේ තීරුව කොටස් දෙකකට කපලා. එක කොටසක් පාට කරලා.'), shapes: [
        { kind: 'rect', x: 80, y: 80, w: 360, h: 90, tone: 'ink' }, { kind: 'path', d: 'M260 80V170', tone: 'ink' }, { kind: 'rect', x: 88, y: 88, w: 164, h: 74, tone: 'primary' }, { kind: 'formula', x: 480, y: 92, tex: '\\frac{1}{2}', size: 44, tone: 'primary' }] },
      { say: l('Here is the same bar cut in thirds. The pieces do not match.', 'එකම තීරුව කොටස් තුනකට කපලා. කෑලි ප්‍රමාණයෙන් සමාන නැහැ.'), shapes: [
        { kind: 'rect', x: 80, y: 220, w: 360, h: 90, tone: 'ink' }, { kind: 'path', d: 'M200 220V310M320 220V310', tone: 'ink' }, { kind: 'rect', x: 88, y: 228, w: 104, h: 74, tone: 'amber' }, { kind: 'formula', x: 480, y: 232, tex: '\\frac{1}{3}', size: 44, tone: 'amber' }] },
      { say: l('Now cut both into sixths. A half is three pieces and a third is two. Together that is five sixths.', 'දැන් දෙකම කොටස් හයකට කපමු. භාගය කෑලි තුනයි, තුනෙන් එක කෑලි දෙකයි. එකතුව හයෙන් පහයි.'), shapes: [
        { kind: 'arrow', x1: 260, y1: 325, x2: 260, y2: 372, tone: 'muted' }, { kind: 'rect', x: 80, y: 385, w: 360, h: 90, tone: 'ink' }, { kind: 'path', d: 'M140 385V475M200 385V475M260 385V475M320 385V475M380 385V475', tone: 'ink' }, { kind: 'rect', x: 86, y: 393, w: 168, h: 74, tone: 'primary' }, { kind: 'rect', x: 266, y: 393, w: 108, h: 74, tone: 'amber' }, { kind: 'formula', x: 480, y: 392, tex: '\\frac{3}{6} + \\frac{2}{6} = \\frac{5}{6}', size: 44, tone: 'emerald' }] },
    ],
    play: { kind: 'fraction-steps', challenge: 'Cut both bars so every piece is the same size, using as few pieces as you can.', tip: 'You are looking for the LCM of 2 and 3.', moves: [{ say: l('If I cut the halves in two, I get quarters. They still do not match the thirds.', 'භාග දෙකට කැපුවාම හතරෙන් පංගු. තවමත් තුනෙන් පංගු එක්ක සමාන නැහැ.'), state: { a: 2, b: 1 } }] },
    multi: { prompt: 'Which of these are equal to $\\frac{2x + 4}{4}$? Choose every right one.', right: ['\\frac{x + 2}{2}', '\\frac{x}{2} + 1'], wrong: [{ tex: '\\frac{x + 4}{2}', why: 'Only the first term was divided by 2.' }, { tex: '\\frac{2x}{4}', why: 'The 4 on top was cancelled as if it was a factor.' }], explain: 'Factorise the top: $2(x + 2)$. Cancel 2 with the 4 below.' },
  },
  'linear-equations': {
    words: /solve for|\bequations?\b|\bunknowns?\b|සමීකරණ/i,
    hook: 'What does “do the same to both sides” mean?',
    idea: l('An equation says two sides are equal. To find x, undo what was done to it, one step at a time, on both sides.', 'සමීකරණයක් කියන්නේ පැති දෙක සමානයි කියන එකයි. x හොයන්න, x ට කරලා තියෙන දේවල් එකින් එක දෙපැත්තෙන්ම අයින් කරන්න.'),
    why: l('Think of a balance scale. Take 5 from one pan only and it tips. Take 5 from both pans and it stays level.', 'තරාදියක් හිතන්න. එක පැත්තකින් විතරක් 5 ක් ගත්තාම ඇල වෙනවා. දෙපැත්තෙන්ම ගත්තාම සමබරයි.'),
    real: l('A bus ticket has a fixed charge and a charge for each stop. If you know the fare, an equation tells you how many stops.', 'බස් ගාස්තුවට ස්ථිර මුදලකුයි නැවතුම් ගණන අනුව මුදලකුයි තියෙනවා. ගාස්තුව දන්නවා නම් නැවතුම් ගණන හොයන්න පුළුවන්.'),
    formulaIds: ['solve-linear', 'expand-bracket'],
    trap: {
      wrong: '2x + 3 = 11 \\;\\Rightarrow\\; 2x = 14',
      right: '2x + 3 = 11 \\;\\Rightarrow\\; 2x = 8',
      student: l('I moved the 3 to the other side, so 11 plus 3 is 14. x is 7!', 'මම 3 අනිත් පැත්තට ගත්තා. 11 + 3 = 14. x = 7!'),
      test: l('Put 7 back in. Two times seven plus three is 17, not 11. It does not balance.', '7 ආපහු දාලා බලන්න. 2 × 7 + 3 = 17. 11 නෙවෙයි. සමබර නැහැ.'),
      rule: l('Numbers do not jump across. You take 3 from both sides, so 11 becomes 8.', 'සංඛ්‍යා අනිත් පැත්තට පනින්නේ නැහැ. දෙපැත්තෙන්ම 3 අඩු කරන නිසා 11 → 8.'),
    },
    board: [
      { say: l('Two boxes and three marbles balance eleven marbles.', 'පෙට්ටි දෙකකුයි බෝල තුනකුයි, බෝල එකොළහක් එක්ක සමබරයි.'), shapes: [
        { kind: 'path', d: 'M120 330H880', tone: 'ink' }, { kind: 'path', d: 'M500 330L450 430H550Z', tone: 'ink' }, { kind: 'rect', x: 150, y: 240, w: 80, h: 80, tone: 'primary' }, { kind: 'rect', x: 245, y: 240, w: 80, h: 80, tone: 'primary' }, { kind: 'circle', x: 360, y: 300, r: 18, tone: 'amber' }, { kind: 'circle', x: 402, y: 300, r: 18, tone: 'amber' }, { kind: 'circle', x: 444, y: 300, r: 18, tone: 'amber' }, { kind: 'text', x: 640, y: 300, text: '11 marbles', size: 40, tone: 'ink' }] },
      { say: l('Take three marbles from each side. It is still level.', 'දෙපැත්තෙන්ම බෝල තුන බැගින් ගන්න. තවමත් සමබරයි.'), shapes: [
        { kind: 'arrow', x1: 402, y1: 270, x2: 402, y2: 175, tone: 'red' }, { kind: 'arrow', x1: 730, y1: 245, x2: 730, y2: 175, tone: 'red' }, { kind: 'text', x: 370, y: 150, text: '− 3', size: 42, tone: 'red' }, { kind: 'text', x: 700, y: 150, text: '− 3', size: 42, tone: 'red' }] },
      { say: l('Two boxes weigh eight, so one box weighs four.', 'පෙට්ටි දෙකක් 8 යි. ඒ නිසා එක පෙට්ටියක් 4 යි.'), shapes: [{ kind: 'formula', x: 250, y: 470, tex: '2x = 8 \\;\\Rightarrow\\; x = 4', size: 48, tone: 'emerald' }] },
    ],
    play: { kind: 'balance', challenge: 'Get one box alone on the left without tipping the scale.', tip: 'Take marbles from both sides first. Then share.', moves: [{ say: l('Watch what happens if I take one marble from the left side only.', 'වම් පැත්තෙන් විතරක් බෝලයක් ගත්තාම මොකද වෙන්නේ කියලා බලන්න.'), state: { a: 2, b: 3, c: 11, tip: 1 } }] },
    multi: { prompt: 'Which steps are fair for $3x + 6 = 18$? Choose every right one.', right: ['3x = 12', 'x + 2 = 6'], wrong: [{ tex: '3x = 24', why: 'Take 6 from both sides, do not add it.' }, { tex: 'x + 6 = 6', why: 'The 6 on the left was not divided by 3.' }], explain: 'You can subtract 6 from both sides, or divide **every** term by 3.' },
  },
  'simultaneous-equations': {
    words: /simultaneous|two equations|pair of equations|සමගාමී/i,
    hook: 'How can two equations find two unknowns?',
    idea: l('One equation with two letters has many answers. Two equations together have one pair that fits both. Remove one letter to find it.', 'අකුරු දෙකක් තියෙන එක සමීකරණයකට පිළිතුරු ගොඩක් තියෙනවා. සමීකරණ දෙකටම හරි යන්නේ එක යුගලයයි. එය හොයන්න එක අකුරක් ඉවත් කරන්න.'),
    why: l('Both equations are true, so adding them keeps things equal. When one letter has + and the other −, they make zero.', 'සමීකරණ දෙකම සත්‍ය නිසා එකතු කළාම තවමත් සමානයි. එක අකුරක් + සහ අනික − නම් එකතුව බිංදුවයි.'),
    real: l('Two shop bills with the same things on them are enough to find the price of each thing.', 'එකම බඩු තියෙන බිල් දෙකක් තිබුණොත් එක එක බඩුවේ මිල හොයන්න පුළුවන්.'),
    formulaIds: ['elimination'],
    trap: {
      wrong: '\\begin{aligned} x + y &= 7 \\\\ 2x + 2y &= 7 \\end{aligned}',
      right: '\\begin{aligned} x + y &= 7 \\\\ 2x + 2y &= 14 \\end{aligned}',
      student: l('I need 2x, so I multiplied by 2. The 7 is fine, it has no letters.', 'මට 2x ඕන නිසා 2 න් ගුණ කළා. 7 ට අකුරු නැති නිසා ඒක එහෙමම තිබ්බා.'),
      test: l('Take x = 3 and y = 4. The first line works. In your second line, 6 plus 8 is 14, not 7.', 'x = 3, y = 4 ගමු. පළමු පේළිය හරි. දෙවෙනි එකේ 6 + 8 = 14, 7 නෙවෙයි.'),
      rule: l('Multiply every term, and the number on the right too.', 'සියලු පද ගුණ කරන්න. දකුණු පැත්තේ සංඛ්‍යාවත් ගුණ කරන්න.'),
    },
    board: [
      { say: l('Here are two equations. Look at the y terms: plus y and minus y.', 'සමීකරණ දෙක බලන්න. y පද: + y සහ − y.'), shapes: [
        { kind: 'formula', x: 160, y: 90, tex: '2x + y = 7', size: 56, tone: 'ink' }, { kind: 'formula', x: 187, y: 180, tex: 'x - y = 2', size: 56, tone: 'ink' }, { kind: 'circle', x: 296, y: 170, r: 78, tone: 'amber' }] },
      { say: l('Add them. The y terms make zero.', 'එකතු කරන්න. y පද බිංදුව වෙනවා.'), shapes: [
        { kind: 'path', d: 'M150 275H480', tone: 'ink' }, { kind: 'text', x: 90, y: 240, text: '+', size: 60, tone: 'primary' }, { kind: 'formula', x: 160, y: 300, tex: '3x = 9', size: 56, tone: 'primary' }] },
      { say: l('So x is 3. Put it back into the first line, and y is 1.', 'ඒ නිසා x = 3. පළමු සමීකරණයට දාලා y = 1.'), shapes: [
        { kind: 'arrow', x1: 330, y1: 332, x2: 520, y2: 332, tone: 'muted' }, { kind: 'formula', x: 545, y: 300, tex: 'x = 3', size: 56, tone: 'emerald' }, { kind: 'formula', x: 545, y: 400, tex: '6 + y = 7 \\Rightarrow y = 1', size: 46, tone: 'emerald' }] },
    ],
    play: { kind: 'order-steps', challenge: 'Put the steps in the right order.', tip: 'First make one letter disappear. Finish by checking.', moves: [] },
    multi: { prompt: 'For $2x + y = 8$ and $x - y = 1$, which lines are true? Choose every right one.', right: ['3x = 9', 'y = 2'], wrong: [{ tex: 'x = 9', why: 'Divide by 3 to get x.' }, { tex: '3x = 7', why: 'Add the numbers on the right too: 8 + 1.' }], explain: 'Adding removes y: $3x = 9$, so $x = 3$. Then $6 + y = 8$, so $y = 2$.' },
  },
  inequalities: {
    words: /inequalit|greater than|less than|number line|අසමානතා/i,
    hook: 'When does the sign turn round?',
    idea: l('An inequality says one side is bigger. Solve it like an equation. The answer is a whole part of the number line, not one number.', 'අසමානතාවක් කියන්නේ එක පැත්තක් විශාලයි කියන එකයි. සමීකරණයක් වගේ විසඳන්න. පිළිතුර එක සංඛ්‍යාවක් නෙවෙයි, සංඛ්‍යා රේඛාවේ කොටසක්.'),
    why: l('Multiplying by a negative turns the number line over. 2 is left of 3, but −2 is right of −3. So the sign must turn too.', 'ඍණ සංඛ්‍යාවකින් ගුණ කළාම සංඛ්‍යා රේඛාව පෙරළෙනවා. 2 < 3, නමුත් −2 > −3. ඒ නිසා ලකුණත් හැරෙනවා.'),
    real: l('“You must be at least 13” is an inequality. So is “spend less than Rs. 500”.', '“අවම වශයෙන් වයස 13 ක් විය යුතුයි” කියන්නේ අසමානතාවක්. “රු. 500 ට අඩුවෙන් වියදම් කරන්න” කියන එකත් එහෙමයි.'),
    formulaIds: ['turn-sign'],
    trap: {
      wrong: '-2x < 6 \\;\\Rightarrow\\; x < -3',
      right: '-2x < 6 \\;\\Rightarrow\\; x > -3',
      student: l('Divide by minus two. x is less than minus three. Same sign, no problem.', '−2 න් බෙදුවා. x < −3. ලකුණ එහෙමමයි.'),
      test: l('Try x = 0. Minus two times zero is 0, and 0 is less than 6. So 0 should be in the answer, but your answer leaves it out.', 'x = 0 දාලා බලමු. −2 × 0 = 0, 0 < 6 හරි. ඒ නිසා 0 පිළිතුරේ තියෙන්න ඕන. නමුත් ඔයාගේ පිළිතුරේ 0 නැහැ.'),
      rule: l('Dividing by a negative turns the sign. Then test one number to be sure.', 'ඍණ සංඛ්‍යාවකින් බෙදුවාම ලකුණ හැරෙනවා. ඊට පස්සේ එක සංඛ්‍යාවක් දාලා බලන්න.'),
    },
    board: [
      { say: l('On the number line, 2 is on the left of 3.', 'සංඛ්‍යා රේඛාවේ 2 තියෙන්නේ 3 ට වම් පැත්තේ.'), shapes: [
        { kind: 'arrow', x1: 80, y1: 180, x2: 920, y2: 180, tone: 'ink' }, { kind: 'path', d: 'M500 165V195M600 165V195M650 165V195M400 165V195M350 165V195', tone: 'ink' }, { kind: 'text', x: 488, y: 240, text: '0', size: 36, tone: 'muted' }, { kind: 'circle', x: 600, y: 180, r: 14, tone: 'primary' }, { kind: 'circle', x: 650, y: 180, r: 14, tone: 'amber' }, { kind: 'text', x: 590, y: 140, text: '2', size: 40, tone: 'primary' }, { kind: 'text', x: 642, y: 140, text: '3', size: 40, tone: 'amber' }] },
      { say: l('Multiply both by minus one. They jump over zero and swap places.', 'දෙකම −1 න් ගුණ කරන්න. බිංදුව පැනලා තැන් මාරු වෙනවා.'), shapes: [
        { kind: 'path', d: 'M600 200C580 300 420 300 400 200', tone: 'primary' }, { kind: 'path', d: 'M650 200C630 360 370 360 350 200', tone: 'amber' }, { kind: 'circle', x: 400, y: 180, r: 14, tone: 'primary' }, { kind: 'circle', x: 350, y: 180, r: 14, tone: 'amber' }, { kind: 'text', x: 382, y: 140, text: '−2', size: 40, tone: 'primary' }, { kind: 'text', x: 318, y: 140, text: '−3', size: 40, tone: 'amber' }] },
      { say: l('Now the order is the other way round. That is why the sign turns.', 'දැන් පිළිවෙළ අනිත් පැත්තට. ලකුණ හැරෙන්නේ ඒ නිසයි.'), shapes: [{ kind: 'formula', x: 220, y: 420, tex: '2 < 3 \\quad\\text{but}\\quad -2 > -3', size: 48, tone: 'emerald' }] },
    ],
    play: { kind: 'number-line', challenge: 'Solve −2x < 6. Move the circle and choose the right direction.', tip: 'Test x = 0. Does it make −2x < 6 true?', moves: [{ say: l('I will put the circle at minus three. Now you choose the direction.', 'මම රවුම −3 ට දානවා. දිශාව තෝරන්නේ ඔයා.'), state: { bound: -3 } }] },
    multi: { prompt: 'Which numbers make $5 - x > 2$ true? Choose every right one.', right: ['0', '-4'], wrong: [{ tex: '3', why: '$5 - 3 = 2$, and 2 is not more than 2.' }, { tex: '6', why: '$5 - 6 = -1$, which is less than 2.' }], explain: 'Take 5 from both sides: $-x > -3$. Turn the sign: $x < 3$.' },
  },
  formulae: {
    words: /\bformula(e|s)?\b|subject of|rearrang|perimeter|\barea of\b|සූත්‍ර/i,
    hook: 'How do I get another letter on its own?',
    idea: l('A formula is a rule that works for any numbers. Changing the subject means getting a different letter alone, with the same steps you use for equations.', 'සූත්‍රයක් කියන්නේ ඕනෑම සංඛ්‍යාවකට හරියන රීතියක්. උක්තය මාරු කරනවා කියන්නේ වෙනත් අකුරක් තනි කරගන්න එකයි. සමීකරණ විසඳන පියවරම තමයි.'),
    why: l('The letters are only numbers you do not know yet. Whatever is allowed with numbers is allowed with letters.', 'අකුරු කියන්නේ තවම නොදන්නා සංඛ්‍යා විතරයි. සංඛ්‍යා වලට කරන්න පුළුවන් දේවල් අකුරු වලටත් පුළුවන්.'),
    real: l('A painter knows the area one tin covers. Rearranging the area formula tells her how high she can paint.', 'තීන්ත ටින් එකකින් පාට කරන්න පුළුවන් වර්ගඵලය දන්නවා නම්, සූත්‍රය මාරු කරලා කොච්චර උසට පාට කරන්න පුළුවන්ද කියලා හොයන්න පුළුවන්.'),
    formulaIds: ['triangle-area', 'rectangle-perimeter', 'speed', 'square-bracket'],
    trap: {
      wrong: 'P = 2(l + w) \\;\\Rightarrow\\; l = P - 2w',
      right: 'P = 2(l + w) \\;\\Rightarrow\\; l = \\frac{P}{2} - w',
      student: l('Take 2w away from P and l is alone. Quick and clean.', 'P වලින් 2w අඩු කළාම l තනි වෙනවා. ඉක්මනට ඉවරයි.'),
      test: l('Try l = 5 and w = 3. P is 16. Your rule gives 16 minus 6, which is 10. But l is 5.', 'l = 5, w = 3 නම් P = 16. ඔයාගේ රීතියෙන් 16 − 6 = 10. නමුත් l = 5.'),
      rule: l('The 2 multiplies the whole bracket. Undo it first.', '2 මුළු වරහනම ගුණ කරනවා. මුලින්ම ඒක අයින් කරන්න.'),
    },
    board: [
      { say: l('Start with the area of a triangle.', 'ත්‍රිකෝණයක වර්ගඵලයෙන් පටන් ගමු.'), shapes: [
        { kind: 'path', d: 'M90 400L380 400L280 140Z', tone: 'ink' }, { kind: 'path', d: 'M280 140V400', tone: 'primary' }, { kind: 'text', x: 220, y: 450, text: 'b', size: 44, tone: 'ink' }, { kind: 'text', x: 294, y: 300, text: 'h', size: 44, tone: 'primary' }, { kind: 'formula', x: 520, y: 100, tex: 'A = \\frac{bh}{2}', size: 52, tone: 'ink' }] },
      { say: l('Two is dividing, so multiply both sides by two.', '2 න් බෙදලා තියෙන නිසා දෙපැත්තම 2 න් ගුණ කරන්න.'), shapes: [{ kind: 'arrow', x1: 600, y1: 195, x2: 600, y2: 240, tone: 'muted' }, { kind: 'text', x: 625, y: 232, text: '× 2', size: 38, tone: 'red' }, { kind: 'formula', x: 520, y: 255, tex: '2A = bh', size: 52, tone: 'ink' }] },
      { say: l('b multiplies h, so divide both sides by b. h is alone.', 'b න් ගුණ වෙලා තියෙන නිසා දෙපැත්තම b න් බෙදන්න. h තනි වුණා.'), shapes: [{ kind: 'arrow', x1: 600, y1: 325, x2: 600, y2: 370, tone: 'muted' }, { kind: 'text', x: 625, y: 362, text: '÷ b', size: 38, tone: 'red' }, { kind: 'formula', x: 520, y: 385, tex: '\\frac{2A}{b} = h', size: 52, tone: 'emerald' }] },
    ],
    play: { kind: 'solid-3d', challenge: 'Make a box with a volume of exactly 60. Drag to turn it.', tip: 'V = l × w × h. Try h = 60 ÷ (l × w).', moves: [{ say: l('If length is 5 and width is 4, what must the height be?', 'දිග 5, පළල 4 නම් උස කීයද?'), state: { l: 5, w: 4, h: 1 } }] },
    multi: { prompt: 'Which are the same as $s = \\frac{d}{t}$? Choose every right one.', right: ['d = st', 't = \\frac{d}{s}'], wrong: [{ tex: 't = \\frac{s}{d}', why: 'This is upside down.' }, { tex: 'd = \\frac{s}{t}', why: 'Multiply both sides by t, do not divide.' }], explain: 'Multiply by t to get $d = st$. Then divide by s to get $t = \\frac{d}{s}$.' },
  },
  graphs: {
    words: /\b(line |straight[- ]line )?graphs?\b|gradient|straight[- ]line|\bcoordinates?\b|\b[xy][- ]axis|y ?= ?mx|ප්‍රස්තාර/i,
    hook: 'What do m and c do to the line?',
    idea: l('Every straight line follows y = mx + c. The number m says how steep it is. The number c says where it crosses the y-axis.', 'හැම සරල රේඛාවක්ම y = mx + c අනුව යනවා. m වලින් බෑවුම කියනවා. c වලින් y අක්ෂය කපන තැන කියනවා.'),
    why: l('Start at height c. Every step to the right adds m. After x steps you have climbed m, x times.', 'උස c වලින් පටන් ගන්නවා. දකුණට එක පියවරක් යනකොට m එකතු වෙනවා. පියවර x කට පස්සේ mx එකතු වෙලා.'),
    real: l('A phone bill with a fixed charge and a cost for each minute makes a straight line graph.', 'ස්ථිර ගාස්තුවක් සහ විනාඩියකට මුදලක් තියෙන දුරකථන බිලක් සරල රේඛාවක් හදනවා.'),
    formulaIds: ['straight-line', 'gradient'],
    trap: {
      wrong: 'm = \\frac{x_2 - x_1}{y_2 - y_1}',
      right: 'm = \\frac{y_2 - y_1}{x_2 - x_1}',
      student: l('x comes before y in the alphabet, so x goes on top.', 'අකාරාදී පිළිවෙළට x මුලින් එන නිසා x උඩින් දැම්මා.'),
      test: l('From (0, 0) to (1, 5) is very steep. Your way gives one fifth, which is nearly flat.', '(0, 0) සිට (1, 5) ට රේඛාව ගොඩක් බෑවුම්. ඔයාගේ විදිහට 1/5, ඒක ගොඩක් පැතලියි.'),
      rule: l('Up goes on top. Climb first, then steps across.', 'උඩට යන ගණන උඩින් ලියන්න. මුලින් නැගීම, ඊට පස්සේ හරහට.'),
    },
    board: [
      { say: l('Draw the axes. The line starts at height one.', 'අක්ෂ අඳිමු. රේඛාව උස 1 න් පටන් ගන්නවා.'), shapes: [
        { kind: 'arrow', x1: 120, y1: 460, x2: 620, y2: 460, tone: 'ink' }, { kind: 'arrow', x1: 160, y1: 500, x2: 160, y2: 60, tone: 'ink' }, { kind: 'circle', x: 160, y: 390, r: 12, tone: 'amber' }, { kind: 'text', x: 108, y: 404, text: '1', size: 38, tone: 'amber' }] },
      { say: l('Go one step across and two steps up. Do it again.', 'හරහට එකයි, උඩට දෙකයි. ආයෙත් ඒකම කරන්න.'), shapes: [
        { kind: 'path', d: 'M160 390H230V250H300V110', tone: 'primary' }, { kind: 'circle', x: 230, y: 250, r: 10, tone: 'primary' }, { kind: 'circle', x: 300, y: 110, r: 10, tone: 'primary' }] },
      { say: l('Join the points. Gradient two, crossing at one. So y equals 2x plus 1.', 'ලක්ෂ්‍ය යා කරන්න. බෑවුම 2, කපන තැන 1. ඒ නිසා y = 2x + 1.'), shapes: [
        { kind: 'path', d: 'M132 446L318 74', tone: 'emerald' }, { kind: 'formula', x: 460, y: 180, tex: 'y = 2x + 1', size: 56, tone: 'emerald' }] },
    ],
    play: { kind: 'line-graph', challenge: 'Make the line pass through both orange points.', tip: 'Set c first, using the point on the y-axis. Then turn the line with m.', moves: [{ say: l('Watch the line get steeper as m grows.', 'm වැඩි වෙනකොට රේඛාව බෑවුම් වෙනවා බලන්න.'), state: { m: 4, c: 0 } }] },
    multi: { prompt: 'Which points are on the line $y = 2x + 1$? Choose every right one.', right: ['(0, 1)', '(3, 7)'], wrong: [{ tex: '(1, 2)', why: '$2 \\times 1 + 1 = 3$, not 2.' }, { tex: '(7, 3)', why: 'The order is (x, y). This one is swapped.' }], explain: 'Put the first number in for x. If you get the second number, the point is on the line.' },
  },
  statistics: {
    words: /\bstatistics?\b|\bmean\b|\bmedian\b|\baverages?\b|frequency table|\bprobability\b|සංඛ්‍යාන|මධ්‍යන්‍ය/i,
    hook: 'What does an average really tell you?',
    idea: l('The mean, median and mode each describe a list with one number. The mean shares the total equally. The median is the middle. The mode is the most common.', 'මධ්‍යන්‍යය, මධ්‍යස්ථය, මාතය: තුනම දත්ත ලැයිස්තුවක් එක සංඛ්‍යාවකින් කියනවා. මධ්‍යන්‍යය = සමානව බෙදූ අගය. මධ්‍යස්ථය = මැද අගය. මාතය = වැඩිපුරම එන අගය.'),
    why: l('Put all the values in one pile and share them equally. That is why you add first and divide after.', 'සියලු අගයන් එක ගොඩකට දාලා සමානව බෙදන්න. මුලින් එකතු කරලා ඊට පස්සේ බෙදන්නේ ඒ නිසයි.'),
    real: l('A batsman’s average is his total runs shared equally between the innings he was out.', 'පිතිකරුවෙකුගේ සාමාන්‍යය කියන්නේ මුළු ලකුණු දැවී ගිය ඉනිම් ගණනින් බෙදපු එකයි.'),
    formulaIds: ['mean', 'total-from-mean'],
    trap: {
      wrong: '\\text{median of } 9, 2, 5 = 2',
      right: '2, 5, 9 \\;\\Rightarrow\\; \\text{median} = 5',
      student: l('The middle one is 2. It is right there in the middle.', 'මැද තියෙන්නේ 2. හරියටම මැද තියෙනවනේ.'),
      test: l('A middle value has one number below it and one above it. Nothing here is smaller than 2, so 2 is not in the middle.', 'මැද අගයට වඩා කුඩා එකකුයි විශාල එකකුයි තියෙන්න ඕන. 2 ට වඩා කුඩා එකක් නැහැ.'),
      rule: l('Put the values in order before you look for the middle.', 'මැද අගය හොයන්න කලින් අගයන් පිළිවෙළට තියන්න.'),
    },
    board: [
      { say: l('Three friends have 2, 7 and 3 sweets.', 'යාළුවෝ තුන් දෙනෙකුට ටොෆි 2, 7, 3 තියෙනවා.'), shapes: [
        { kind: 'rect', x: 140, y: 340, w: 90, h: 80, tone: 'primary' }, { kind: 'rect', x: 290, y: 140, w: 90, h: 280, tone: 'primary' }, { kind: 'rect', x: 440, y: 300, w: 90, h: 120, tone: 'primary' }, { kind: 'path', d: 'M100 420H570', tone: 'ink' }, { kind: 'text', x: 172, y: 465, text: '2', size: 40, tone: 'ink' }, { kind: 'text', x: 322, y: 465, text: '7', size: 40, tone: 'ink' }, { kind: 'text', x: 472, y: 465, text: '3', size: 40, tone: 'ink' }] },
      { say: l('Put them all together and share. Everyone gets four.', 'ඔක්කොම එකතු කරලා බෙදුවාම එක්කෙනෙකුට 4 යි.'), shapes: [
        { kind: 'path', d: 'M100 260H570', tone: 'amber' }, { kind: 'arrow', x1: 335, y1: 200, x2: 190, y2: 300, tone: 'amber' }, { kind: 'arrow', x1: 335, y1: 200, x2: 485, y2: 280, tone: 'amber' }, { kind: 'formula', x: 610, y: 215, tex: '\\frac{2 + 7 + 3}{3} = 4', size: 46, tone: 'emerald' }] },
    ],
    play: { kind: 'mean-dots', challenge: 'Change the bars so the mean is exactly 6.', tip: 'There are 5 bars, so the total must be 30.', moves: [{ say: l('One very tall bar pulls the mean up, but the median stays.', 'එක තීරුවක් ගොඩක් උස වුණාම මධ්‍යන්‍යය උඩට යනවා. මධ්‍යස්ථය එහෙමමයි.'), state: { v0: 3, v1: 4, v2: 4, v3: 5, v4: 10 } }] },
    multi: { prompt: 'For the list $3, 3, 5, 9$, which are right? Choose every right one.', right: ['\\text{mean} = 5', '\\text{median} = 4'], wrong: [{ tex: '\\text{mode} = 9', why: 'The mode is the most common value, 3.' }, { tex: '\\text{range} = 9', why: 'The range is $9 - 3 = 6$.' }], explain: 'Total is 20 and $20 \\div 4 = 5$. The middle two are 3 and 5, so the median is 4.' },
  },
  'word-problems': {
    words: /word problem|story problem|\bstor(y|ies) into\b|වාක්‍ය ගැටලු/i,
    hook: 'How do I turn a story into an equation?',
    idea: l('Read it three times. First for the story. Then mark what is given and what is asked. Last, choose a letter and write each fact in maths.', 'තුන් වතාවක් කියවන්න. මුලින් කතාව තේරුම් ගන්න. ඊට පස්සේ දීලා තියෙන දේ සහ අහන දේ ලකුණු කරන්න. අන්තිමට අකුරක් තෝරලා එක එක කරුණ ගණිතයෙන් ලියන්න.'),
    why: l('The words hide the maths. Once each fact is a short line of maths, it becomes an equation you already know how to solve.', 'වචන ඇතුළේ ගණිතය හැංගිලා. එක එක කරුණ කෙටි පේළියක් කළාම, ඔයා දන්න සමීකරණයක් වෙනවා.'),
    real: l('Every shop bill, bus fare and phone plan is a word problem somebody has to solve.', 'හැම කඩ බිලක්ම, බස් ගාස්තුවක්ම, දුරකථන පැකේජයක්ම වාක්‍ය ගැටලුවක්.'),
    formulaIds: ['solve-linear', 'rectangle-perimeter'],
    trap: {
      wrong: '\\text{“5 more than } x\\text{”} = 5x',
      right: '\\text{“5 more than } x\\text{”} = x + 5',
      student: l('Five more, so five x. More means times, right?', '5 ක් වැඩියි නිසා 5x. වැඩියි කියන්නේ වැඩි කිරීමනේ?'),
      test: l('If I am 10, five more than my age is 15. Five times my age is 50. I am not that old.', 'මගේ වයස 10 නම්, 5 ක් වැඩි වුණාම 15. 5 ගුණයක් නම් 50. මම එච්චර වයස නැහැ.'),
      rule: l('“More than” adds. “Times as many” multiplies. Test with a small number.', '“වැඩියි” කියන්නේ එකතු කිරීම. “ගුණයක්” කියන්නේ ගුණ කිරීම. කුඩා සංඛ්‍යාවක් දාලා බලන්න.'),
    },
    board: [
      { say: l('Four pens and one book cost 220 rupees. Mark the facts.', 'පෑන් 4 කුයි පොතකුයි රු. 220. කරුණු ලකුණු කරමු.'), shapes: [
        { kind: 'text', x: 70, y: 110, text: '4 pens and 1 book cost Rs. 220', size: 42, tone: 'ink' }, { kind: 'path', d: 'M70 130H195', tone: 'primary' }, { kind: 'path', d: 'M285 130H395', tone: 'amber' }, { kind: 'path', d: 'M490 130H640', tone: 'emerald' }] },
      { say: l('Each mark becomes a piece of maths.', 'එක එක ලකුණ ගණිත කොටසක් වෙනවා.'), shapes: [
        { kind: 'arrow', x1: 132, y1: 150, x2: 132, y2: 230, tone: 'primary' }, { kind: 'arrow', x1: 340, y1: 150, x2: 270, y2: 230, tone: 'amber' }, { kind: 'arrow', x1: 565, y1: 150, x2: 430, y2: 230, tone: 'emerald' }, { kind: 'formula', x: 100, y: 245, tex: '4p', size: 56, tone: 'primary' }, { kind: 'formula', x: 180, y: 245, tex: '+\\; b', size: 56, tone: 'amber' }, { kind: 'formula', x: 310, y: 245, tex: '= 220', size: 56, tone: 'emerald' }] },
      { say: l('Now it is just an equation. The story is gone.', 'දැන් මේක සමීකරණයක් විතරයි. කතාව ඉවරයි.'), shapes: [{ kind: 'text', x: 70, y: 400, text: 'p = price of a pen, b = price of a book', size: 38, tone: 'muted' }] },
    ],
    play: { kind: 'match-game', challenge: 'Match each sentence to its maths before time runs out.', tip: '“Less than” turns the order round: 3 less than x is x − 3.', moves: [] },
    multi: { prompt: 'A shirt costs Rs. $s$. Which show “Rs. 200 less than twice the price”? Choose every right one.', right: ['2s - 200', 's + s - 200'], wrong: [{ tex: '200 - 2s', why: 'The order is turned round.' }, { tex: '2(s - 200)', why: 'This takes 200 off before doubling.' }], explain: 'Twice the price is $2s$. Rs. 200 less than that is $2s - 200$.' },
  },
};

/** "Chemical equations", "gender inequality" and "what does democracy mean" are not maths lessons. */
const NOT_MATHS = /\b(chemical|chemistry|social|gender|income|economic|racial|empirical|molecular)\b|\b(does|do|did)\b.*\bmean\b/i;
export function guessTopic(text: string): TopicId {
  if (NOT_MATHS.test(text)) return 'other';
  const order: PracticeTopic[] = ['simultaneous-equations', 'algebraic-fractions', 'inequalities', 'statistics', 'graphs', 'formulae', 'word-problems', 'linear-equations'];
  return order.find((id) => TOPICS[id].words.test(text)) ?? 'other';
}
/** Looks at the maths itself first, then the words around it. */
export function topicOfQuestion(text: string): TopicId {
  const plain = text.replace(/\$/g, ' ');
  if (/\bmake\b.*\bsubject\b|\buse\b.*=.*\bfind\b/i.test(plain)) return 'formulae';
  if (plain.split(/\s+/).length > 14 && /\b(cost|price|age|older|bought|total|perimeter|charges|paid|sum)\b/i.test(plain)) return 'word-problems';
  if (/[<>≤≥]|\\le|\\ge/.test(plain)) return 'inequalities';
  if ((plain.match(/=/g) ?? []).length >= 2 && /\b(and|;|,)\b|;|,/.test(plain) && /[a-z]\s*[+-]\s*\d*[a-z]/i.test(plain)) return 'simultaneous-equations';
  if (/\b(mean|median|mode|range|average)\b/i.test(plain)) return 'statistics';
  if (/\b(gradient|graph|line)\b/i.test(plain)) return 'graphs';
  if (/=/.test(plain)) return 'linear-equations';
  if (/\\frac|\/|simplif|single fraction/i.test(plain)) return 'algebraic-fractions';
  return guessTopic(plain);
}
