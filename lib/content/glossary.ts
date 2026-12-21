export interface Term {
  id: string;
  en: string;
  si: string;
  meaning: string;
  meaningSi: string;
  example: string;
  /** Other spellings that point to the same entry. */
  forms: string[];
}
const term = (en: string, si: string, meaning: string, meaningSi: string, example: string, forms: string[] = []): Term => ({
  id: en.replace(/\s+/g, '-'), en, si, meaning, meaningSi, example, forms: [en, ...forms],
});

export const GLOSSARY: Term[] = [
  term('factorise', 'සාධක සොයන්න', 'Write something as a product, the reverse of expanding.', 'ගුණිතයක් ලෙස ලියන්න. ප්‍රසාරණය කිරීමේ අනිත් පැත්ත.', '$2x + 6 = 2(x + 3)$', ['factorising', 'factorize', 'factorised']),
  term('factor', 'සාධකය', 'A number or expression that multiplies to make another.', 'ගුණ වී වෙනත් අගයක් සාදන සංඛ්‍යාවක් හෝ ප්‍රකාශනයක්.', '3 is a factor of 12 because $3 \\times 4 = 12$', ['factors', 'common factor']),
  term('expand', 'ප්‍රසාරණය කරන්න', 'Multiply out a bracket.', 'වරහනක් ගුණ කර ඉවත් කරන්න.', '$3(x + 2) = 3x + 6$', ['expanding', 'expanded']),
  term('simplify', 'සුළු කරන්න', 'Write in the shortest equal form.', 'සමාන අගයක් ඇති කෙටිම ආකාරයට ලියන්න.', '$2x + 3x = 5x$', ['simplest form', 'simplifying']),
  term('denominator', 'හරය', 'The bottom number of a fraction.', 'භාගයක පහළ සංඛ්‍යාව.', 'In $\\frac{3}{4}$ the denominator is 4', ['denominators']),
  term('common denominator', 'පොදු හරය', 'One bottom number that all the fractions can share.', 'භාග හැම එකටම දාන්න පුළුවන් එකම පහළ සංඛ්‍යාව.', 'For $\\frac{1}{2}$ and $\\frac{1}{3}$ a common denominator is 6', ['common denominators']),
  term('numerator', 'ලවය', 'The top number of a fraction.', 'භාගයක ඉහළ සංඛ්‍යාව.', 'In $\\frac{3}{4}$ the numerator is 3', ['numerators']),
  term('coefficient', 'සංගුණකය', 'The number that multiplies a letter.', 'අකුරක් ගුණ කරන සංඛ්‍යාව.', 'In $5x$ the coefficient is 5', ['coefficients']),
  term('equation', 'සමීකරණය', 'A statement that two sides are equal.', 'පැති දෙකක් සමාන බව කියන ප්‍රකාශයක්.', '$2x + 1 = 7$', ['equations']),
  term('expression', 'ප්‍රකාශනය', 'Numbers and letters with no equals sign.', 'සමාන ලකුණක් නැති සංඛ්‍යා සහ අකුරු.', '$3x + 2$', ['expressions']),
  term('inequality', 'අසමානතාව', 'A statement that one side is bigger or smaller.', 'එක පැත්තක් විශාල හෝ කුඩා බව කියන ප්‍රකාශයක්.', '$x > 3$', ['inequalities', 'inequality sign']),
  term('substitute', 'ආදේශ කරන්න', 'Put a number in place of a letter.', 'අකුරක් වෙනුවට සංඛ්‍යාවක් දාන්න.', 'If $x = 2$, then $3x = 6$', ['substitution', 'substituting']),
  term('subject', 'උක්තය', 'The letter that stands alone on one side of a formula.', 'සූත්‍රයක එක පැත්තක තනියම තියෙන අකුර.', 'In $A = lw$ the subject is $A$'),
  term('formula', 'සූත්‍රය', 'A rule written with letters.', 'අකුරු වලින් ලියූ රීතියක්.', '$A = \\frac{bh}{2}$', ['formulae', 'formulas']),
  term('gradient', 'අනුක්‍රමණය', 'How steep a line is.', 'රේඛාවක බෑවුම කොපමණද යන්න.', '$\\frac{\\text{change in } y}{\\text{change in } x}$', ['gradients', 'slope']),
  term('intercept', 'අන්තඃඛණ්ඩය', 'Where a line crosses an axis.', 'රේඛාවක් අක්ෂයක් කපන තැන.', '$y = 2x + 3$ crosses the y-axis at 3', ['y-intercept', 'intercepts']),
  term('coordinates', 'ඛණ්ඩාංක', 'Two numbers that fix a point on a graph.', 'ප්‍රස්තාරයක ලක්ෂ්‍යයක් පෙන්වන සංඛ්‍යා දෙක.', '$(3, 5)$ is 3 across and 5 up', ['coordinate']),
  term('mean', 'මධ්‍යන්‍යය', 'The total shared equally.', 'එකතුව සමානව බෙදූ අගය.', 'Mean of 2, 4, 6 is 4'),
  term('median', 'මධ්‍යස්ථය', 'The middle value when in order.', 'පිළිවෙළට තැබූ විට මැද අගය.', 'Median of 2, 5, 9 is 5'),
  term('mode', 'මාතය', 'The value that appears most often.', 'වැඩිම වාරයක් එන අගය.', 'Mode of 3, 3, 7 is 3'),
  term('range', 'පරාසය', 'Biggest minus smallest.', 'විශාලතම අගය − කුඩාම අගය.', 'Range of 2, 5, 9 is 7'),
  term('perimeter', 'පරිමිතිය', 'The distance all the way round a shape.', 'හැඩයක් වටේ දුර.', 'A 4 by 3 rectangle has perimeter 14'),
  term('term', 'පදය', 'One piece of an expression, split by + or −.', '+ හෝ − වලින් වෙන් වූ කොටසක්.', '$3x + 2$ has two terms', ['terms']),
  term('LCM', 'කුඩාම පොදු ගුණාකාරය', 'The smallest number that both numbers divide into.', 'සංඛ්‍යා දෙකෙන්ම බෙදෙන කුඩාම සංඛ්‍යාව.', 'LCM of 4 and 6 is 12'),
  term('simultaneous equations', 'සමගාමී සමීකරණ', 'Two equations that are true at the same time.', 'එකම වෙලාවේ සත්‍ය වන සමීකරණ දෙකක්.', '$x + y = 5$ and $x - y = 1$'),
  term('bracket', 'වරහන', 'The marks ( ) that group things together.', 'දේවල් එකට තබන ( ) ලකුණු.', '$2(x + 1)$', ['brackets']),
  term('estimate', 'ඇස්තමේන්තුව', 'A quick rough answer.', 'ඉක්මන් දළ පිළිතුරක්.', '$19 \\times 5$ is about 100', ['estimation']),
];

const byForm = new Map(GLOSSARY.flatMap((entry) => entry.forms.map((f) => [f.toLowerCase(), entry] as const)));
export const findTerm = (word: string) => byForm.get(word.toLowerCase());
export const TERM_PATTERN = new RegExp(
  `\\b(${[...byForm.keys()].sort((a, b) => b.length - a.length).map((f) => f.replace(/-/g, '\\-')).join('|')})\\b`,
  'gi',
);
