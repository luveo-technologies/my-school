/**
 * Turns English text into the sound signs Kokoro reads. The rules for numbers, money and short words
 * follow kokoro-js (Apache 2.0), so the server and the browser say everything in the same way.
 */
const years = (m) => {
  if (m.includes('.')) return m;
  if (m.includes(':')) {
    const [h, min] = m.split(':').map(Number);
    return min === 0 ? `${h} o'clock` : min < 10 ? `${h} oh ${min}` : `${h} ${min}`;
  }
  const year = parseInt(m.slice(0, 4), 10);
  if (year < 1100 || year % 1000 < 10) return m;
  const [left, right, s] = [m.slice(0, 2), parseInt(m.slice(2, 4), 10), m.endsWith('s') ? 's' : ''];
  if (year % 1000 >= 100) {
    if (right === 0) return `${left} hundred${s}`;
    if (right < 10) return `${left} oh ${right}${s}`;
  }
  return `${left} ${right}${s}`;
};
const money = (m) => {
  const [name, small, smalls] = m[0] === '$' ? ['dollar', 'cent', 'cents'] : ['pound', 'penny', 'pence'];
  const sum = m.slice(1);
  if (Number.isNaN(Number(sum))) return `${sum} ${name}s`;
  const [whole, part] = sum.split('.');
  const big = `${whole} ${name}${whole === '1' ? '' : 's'}`;
  if (part === undefined) return big;
  const n = parseInt(part.padEnd(2, '0'), 10);
  return `${big} and ${n} ${n === 1 ? small : smalls}`;
};
const decimals = (m) => { const [a, b] = m.split('.'); return `${a} point ${b.split('').join(' ')}`; };

export const plain = (text) => text
  .replace(/[‘’]/g, "'").replace(/«/g, '“').replace(/»/g, '”').replace(/[“”]/g, '"').replace(/\(/g, '«').replace(/\)/g, '»')
  .replace(/[^\S \n]/g, ' ').replace(/ {2,}/g, ' ').replace(/(?<=\n) +(?=\n)/g, '')
  .replace(/\bD[Rr]\.(?= [A-Z])/g, 'Doctor').replace(/\b(?:Mr\.|MR\.(?= [A-Z]))/g, 'Mister').replace(/\b(?:Ms\.|MS\.(?= [A-Z]))/g, 'Miss').replace(/\b(?:Mrs\.|MRS\.(?= [A-Z]))/g, 'Mrs')
  .replace(/\betc\.(?! [A-Z])/gi, 'etc').replace(/\b(y)eah?\b/gi, "$1e'a")
  .replace(/\d*\.\d+|\b\d{4}s?\b|(?<!:)\b(?:[1-9]|1[0-2]):[0-5]\d\b(?!:)/g, years)
  .replace(/(?<=\d),(?=\d)/g, '')
  .replace(/[$£]\d+(?:\.\d+)?(?: hundred| thousand| (?:[bm]|tr)illion)*\b|[$£]\d+\.\d\d?\b/gi, money)
  .replace(/\d*\.\d+/g, decimals)
  .replace(/(?<=\d)-(?=\d)/g, ' to ').replace(/(?<=\d)S/g, ' S')
  .replace(/(?<=[BCDFGHJ-NP-TV-Z])'?s\b/g, "'S").replace(/(?<=X')S\b/g, 's')
  .replace(/(?:[A-Za-z]\.){2,} [a-z]/g, (m) => m.replace(/\./g, '-')).replace(/(?<=[A-Z])\.(?=[A-Z])/gi, '-')
  .trim();

const MARKS = /(\s*[;:,.!?¡¿—…"«»“”(){}[\]]+\s*)+/g;
/** `phonemize` is given, so that this file needs no other one. */
export async function sounds(text, british, phonemize) {
  const pieces = [];
  let at = 0;
  const clean = plain(text);
  for (const m of clean.matchAll(MARKS)) {
    if (at < m.index) pieces.push(phonemize(clean.slice(at, m.index), british ? 'en' : 'en-us').then((s) => s.join(' ')));
    pieces.push(m[0]);
    at = m.index + m[0].length;
  }
  if (at < clean.length) pieces.push(phonemize(clean.slice(at), british ? 'en' : 'en-us').then((s) => s.join(' ')));
  const all = (await Promise.all(pieces)).join('')
    .replace(/kəkˈoːɹoʊ/g, 'kˈoʊkəɹoʊ').replace(/kəkˈɔːɹəʊ/g, 'kˈəʊkəɹəʊ').replace(/ʲ/g, 'j').replace(/r/g, 'ɹ').replace(/x/g, 'k').replace(/ɬ/g, 'l')
    .replace(/(?<=[a-zɹː])(?=hˈʌndɹɪd)/g, ' ').replace(/ z(?=[;:,.!?¡¿—…"«»“” ]|$)/g, 'z');
  return (british ? all : all.replace(/(?<=nˈaɪn)ti(?!ː)/g, 'di')).trim();
}
