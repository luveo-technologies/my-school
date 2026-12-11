const LOW = '₀₁₂₃₄₅₆₇₈₉';
/** LaTeX as ordinary text, for PowerPoint, scripts, screen readers and speech. */
const SIGNS: [RegExp, string][] = [
  [/\\begin\{aligned\}|\\end\{aligned\}/g, ''], [/\\\\/g, ';  '], [/&/g, ''], [/\\times/g, '×'], [/\\div/g, '÷'], [/\\le(?![a-z])/g, '≤'], [/\\ge(?![a-z])/g, '≥'],
  [/\\Rightarrow/g, '⇒'], [/\\cdot/g, '·'], [/\\pi/g, 'π'], [/\\(?:long)?rightarrow|\\to(?![a-z])/g, ' → '], [/\\(?:long)?leftarrow/g, ' ← '], [/\\rightleftharpoons/g, ' ⇌ '], [/\\approx/g, '≈'], [/\\n(?:e|eq)(?![a-z])/g, '≠'], [/\\circ/g, '°'], [/\\%/g, '%'], [/\\(?:quad|qquad|,|;|!|:)/g, ' '], [/\\ /g, ' '], [/\^2/g, '²'], [/\^3/g, '³'],  [/\\[a-zA-Z]+/g, ''], [/[{}]/g, ''],
];
export function texToPlain(tex: string): string {
  let out = tex.replace(/\\(?:text|mathrm|ce)\{([^}]*)\}/g, '$1').replace(/_\{(\d+)\}/g, (_, d: string) => [...d].map((x) => LOW[+x]).join('')).replace(/\^\{?\\circ\}?/g, '°');
  for (let i = 0; i < 4 && out.includes('\\frac'); i++)
    out = out.replace(/\\frac\{((?:[^{}]|\{[^{}]*\})*)\}\{((?:[^{}]|\{[^{}]*\})*)\}|\\frac(\d)(\d)/g, (_, a: string, b: string, c?: string, d?: string) => {
      const wrap = (s: string) => (/[\s+\-]/.test(s.trim()) ? `(${s})` : s);
      return `${wrap(a ?? c!)}/${wrap(b ?? d!)}`;
    });
  for (const [from, to] of SIGNS) out = out.replace(from, to);
  return out.replace(/_(\d)/g, (_, d: string) => LOW[+d]).replace(/\s+/g, ' ').trim();
}
export const plainText = (text: string) => text.replace(/\$([^$]+)\$/g, (_, tex: string) => texToPlain(tex)).replace(/\*\*/g, '');

/** What a teacher would say out loud. */
const UNITS: Record<string, string> = { km: 'kilometres', cm: 'centimetres', mm: 'millimetres', m: 'metres', kg: 'kilograms', g: 'grams', mg: 'milligrams', l: 'litres', L: 'litres', ml: 'millilitres', mL: 'millilitres', s: 'seconds', h: 'hours', min: 'minutes', kJ: 'kilojoules', J: 'joules', N: 'newtons', W: 'watts', V: 'volts', A: 'amps', Hz: 'hertz', Pa: 'pascals' };
const say = (n: string, unit: string) => (Number(n) === 1 ? unit.replace(/s$/, '') : unit);
/** Text as a teacher would say it: signs, units, formulas and short forms become words. */
export function toSpeech(text: string): string {
  return plainText(text)
    // Small numbers of a formula: CO₂ is said "C O 2".
    .replace(/(\d)(?=(?:[A-Z][a-z]?)+[₀-₉])/g, '$1 ').replace(/\b([a-z])([₀-₉]+)/g, (_, a: string, d: string) => `${a} ${[...d].map((x) => LOW.indexOf(x)).join('')}`)
    .replace(/\b((?:[A-Z][a-z]?[₀-₉]*)*[A-Z][a-z]?[₀-₉]+(?:[A-Z][a-z]?[₀-₉]*)*)/g, (m) => m.replace(/[₀-₉]/g, (d) => String(LOW.indexOf(d))).replace(/([A-Z][a-z]?|\d+)(?=.)/g, '$1 '))
    .replace(/\b(CO|H|O|N|SO|NO|NH|CH)([2-4])(O?)\b/g, (_, a: string, n: string, o: string) => `${[...a].join(' ')} ${n}${o && ' O'}`)
    .replace(/\be\.\s?g\.,?/gi, 'for example,').replace(/\bi\.\s?e\.,?/gi, 'that is,').replace(/\bvs\.?(?=\s)/gi, 'versus').replace(/\bapprox\./gi, 'about').replace(/\s&\s/g, ' and ').replace(/\bQ(\d)\b/g, 'question $1')
    .replace(/(-?\d[\d.,]*)\s?°\s?C\b/g, '$1 degrees Celsius').replace(/°/g, ' degrees').replace(/(\d)\s?%/g, '$1 percent')
    .replace(/(\d[\d.,]*)\s?(km|m)\s?\/\s?(h|s)\b/g, (_, n: string, a: string, b: string) => `${n} ${UNITS[a]} per ${b === 'h' ? 'hour' : 'second'}`)
    .replace(/(\d[\d.,]*)\s?(km|cm|mm|m)([²³])/g, (_, n: string, a: string, p: string) => `${n} ${p === '²' ? 'square' : 'cubic'} ${UNITS[a]}`)
    .replace(/(\d[\d.,]*)\s(km|cm|mm|m|kg|g|mg|l|L|ml|mL|s|h|min|kJ|J|N|W|V|A|Hz|Pa)(?![\w²³/])/g, (_, n: string, a: string) => `${n} ${say(n, UNITS[a])}`)
    .replace(/(\d)(km|cm|mm|kg|mg|ml|mL|kJ|Hz)(?![\w²³/])/g, (_, n: string, a: string) => `${n} ${UNITS[a]}`)
    .replace(/\s*(?:→|⟶|⇒|➜)\s*/g, ', then ').replace(/[•▪●]\s*/g, '').replace(/\s[–—]\s/g, ', ').replace(/(\d)\s?[–—]\s?(\d)/g, '$1 to $2')
    .replace(/×/g, ' times ').replace(/÷/g, ' divided by ').replace(/≤/g, ' is less than or equal to ').replace(/≥/g, ' is greater than or equal to ').replace(/≈/g, ' is about ').replace(/≠/g, ' is not equal to ').replace(/√/g, ' the square root of ')
    .replace(/</g, ' is less than ').replace(/>/g, ' is greater than ').replace(/=/g, ' equals ').replace(/²/g, ' squared').replace(/³/g, ' cubed')
    .replace(/(\w|\))\s*\/\s*(\w|\()/g, (_, a: string, b: string) => (/[a-z]/i.test(a) && /[a-z]/i.test(b) ? `${a} or ${b}` : `${a} over ${b}`)).replace(/\s[-−]\s/g, ' minus ').replace(/(^|[\s(])[-−](?=[\da-z])/gi, '$1minus ').replace(/\s\+\s/g, ' plus ')
    // "3x" is two words, and a letter alone is said by its name.
    .replace(/\b(\d+)([a-z])\b(?!['’])/g, '$1 $2')
    .replace(/Rs\.\s*([\d,]+)/g, '$1 rupees').replace(/[“”()*_#]/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,.!?;:])/g, '$1').trim();
}
