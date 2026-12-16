/**
 * Most Sinhala school books are typed with an old font (FM Abhaya and its family). In the file, "ගණිතය" is stored as ".Ks;h".
 * This turns those letters into real Sinhala, so that the app and an AI model can read the book.
 */
const HAL = '\u0DCA';
const ZWJ = '\u200D';
const RA = `${HAL}${ZWJ}ර`;
const YA = `${HAL}${ZWJ}ය`;

/** One key of the old font: a consonant, sometimes with its sign already on it. */
const LETTERS: Record<string, string> = {
  l: 'ක', L: 'ඛ', '.': 'ග', '>': 'ඝ', X: 'ඞ', p: 'ච', P: 'ඡ', c: 'ජ', C: 'ඣ', '[': 'ඤ', '{': 'ඥ', g: 'ට', G: 'ඨ', v: 'ඩ', V: 'ඪ', K: 'ණ', '~': 'ඬ', ';': 'ත', ':': 'ථ', o: 'ද', O: 'ධ', k: 'න', '|': 'ඳ',
  m: 'ප', M: 'ඵ', n: 'බ', N: 'භ', u: 'ම', U: 'ඹ', h: 'ය', r: 'ර', ',': 'ල', j: 'ව', Y: 'ශ', I: 'ෂ', i: 'ස', y: 'හ', '<': 'ළ', '*': 'ෆ', Õ: 'ඟ',
  ú: 'වි', ù: 'වී', õ: `ව${HAL}`, ñ: 'මි', ó: 'මී', ï: `ම${HAL}`, ä: 'ඩි', ã: 'ඩී', â: `ඩ${HAL}`, È: 'දි', '§': 'දී', ÿ: 'දු', '¥': 'දූ', ø: `ද${RA}`, µ: `ද${YA}`, ì: 'බි', î: 'බී', í: `බ${HAL}`, ð: 'ජි', Ô: 'ජී', æ: `ද${HAL}${ZWJ}ධ`,
  á: 'ති', à: 'ටි', Ü: `ට${HAL}`, Ý: `ට${HAL}`, Á: 'ඨි', À: 'ඨී', Ú: `ඨ${HAL}`, Ñ: 'චි', Ö: 'ඡි', Þ: 'ඡී', ö: `ච${HAL}`, ß: 'රි', Í: 'රී', '¿': 'ළු', '¨': 'ලු', Æ: 'ලූ', '¬': 'ඳූ', '÷': 'ඳු', '¢': 'ඳී', Ì: 'ඳි', '¢ ': 'ඳී', ò: 'ඹි', ô: 'ඹී', ê: `ඹ${HAL}`, å: 'ඬි', Ë: 'ඛි', Å: `ඛ${HAL}`, Ä: 'ඛී', ë: `ක${HAL}`, é: 'ඬි', '¾': `ර${HAL}`,
};
/** A small hook before a letter gives it the nasal sound. */
const NASAL: Record<string, string> = { ද: 'ඳ', ග: 'ඟ', ඩ: 'ඬ', බ: 'ඹ' };
/** Vowels that stand alone. Longer ones first. */
const VOWELS: [string, string][] = [['wd', 'ආ'], ['we', 'ඇ'], ['wE', 'ඈ'], ['w', 'අ'], ['W!', 'ඌ'], ['W', 'උ'], ['b', 'ඉ'], ['B', 'ඊ'], ['R', 'ඍ'], ['ft', 'ඓ'], ['ta', 'ඒ'], ['t', 'එ'], ['T!', 'ඖ'], ['T', 'ඔ'], ['´', 'ඕ']];
const SIGNS: Record<string, string> = { d: 'ා', e: 'ැ', E: 'ෑ', s: 'ි', S: 'ී', q: 'ු', '=': 'ු', Q: 'ූ', '+': 'ූ', D: 'ෘ' };
const MARKS: Record<string, string> = { '"': ',', "'": '.', '^': '(', '&': ')', '@': '?', $: '/', '‍': '', z: '‘', Z: '’', x: 'ං', '#': ':', '-': '-', '¶': '"', '˜': '”', '—': '“', '“': '“' };
const isSinhala = (c: string) => /[\u0D80-\u0DFF]/.test(c);

function wordFrom(w: string): string {
  let out = '';
  let i = 0;
  while (i < w.length) {
    const vowel = VOWELS.find(([k]) => w.startsWith(k, i));
    if (vowel) { out += vowel[1]; i += vowel[0].length; continue; }
    if (w[i] === '/') { out += 'රැ'; i++; continue; }
    if (w[i] === '?' && i + 1 < w.length) { out += 'රෑ'; i++; continue; }
    if (w[i] === '›') { out += `ශ${RA}ී`; i++; continue; }
    // The "e" sign is typed before its letter.
    let e = 0;
    while (w[i] === 'f' && e < 2) { e++; i++; }
    const hook = w[i] === '`' && !!LETTERS[w[i + 1]];
    if (hook) i++;
    // A real full stop comes only after a bracket, because the full stop of this font is on another key.
    let letter = w[i] === '.' && w[i - 1] === ')' ? '' : LETTERS[w[i]];
    if (hook) letter = (NASAL[letter[0]] ?? letter[0]) + letter.slice(1);
    if (letter) {
      out += letter;
      // "re" and "rE" are the two letters whose u-sign sits on the side.
      if (w[i] === 'r' && !e && (w[i + 1] === 'e' || w[i + 1] === 'E')) { out += w[i + 1] === 'e' ? 'ු' : 'ූ'; i += 2; continue; }
      i++;
      ({ out, i } = signs(w, i, out, e));
      continue;
    }
    if (e) { out += e === 2 ? 'ෛ' : 'ෙ'; continue; }
    out += MARKS[w[i]] ?? SIGNS[w[i]] ?? (w[i] === 'a' ? HAL : w[i] === '%' ? RA : w[i] === 'H' ? YA : w[i]);
    i++;
  }
  return out;
}
/** Reads what follows a letter and puts it in the order that Unicode wants. */
function signs(w: string, from: number, before: string, e: number): { out: string; i: number } {
  let i = from;
  let join = '';
  let sign = '';
  let hal = false;
  let long = '';
  for (; i < w.length; i++) {
    const c = w[i];
    if (c === '%') join += RA;
    else if (c === 'H') join += YA;
    else if (c === 'a' && !hal) hal = true;
    else if (c === '!' && e) long = 'ෞ';
    else if (c === 'D' && sign === 'ෘ') sign = 'ෲ';
    else if (SIGNS[c] && (!sign || sign === SIGNS[c])) sign = SIGNS[c];
    else break;
  }
  // A letter such as "ï" already carries its hal sign.
  let body = before;
  if (body.endsWith(HAL) && (e || join)) { body = body.slice(0, -1); hal = hal || !!e; }
  // A sign that is part of the letter goes after the joined ra or ya.
  const last = join && /[\u0DCF-\u0DDF]$/.test(body) ? body.at(-1)! : '';
  if (last) { body = body.slice(0, -1); sign = sign || last; }
  if (e === 2) return { out: `${body}${join}ෛ`, i };
  if (e) return { out: `${body}${join}${long || (sign === 'ා' ? (hal ? 'ෝ' : 'ො') : hal ? 'ේ' : 'ෙ')}${sign && sign !== 'ා' ? sign : ''}`, i };
  return { out: `${body}${join}${sign}${hal ? HAL : ''}`, i };
}

const OLD = /(^|[\s^"'&])(yd|iy|fuu|we;s|jk|fõ|ksid|fï|lrk|w;r|,o|úg|we;|m%Yak|i|\|yd)(?=$|[\s^"'&])/g;
const ENGLISH = /\b(the|of|and|is|are|to|in|that|for|with)\b/gi;
const count = (text: string, rule: RegExp) => (text.match(rule) ?? []).length;
/** Which letters a text is written with. "old" is the old Sinhala font, "none" cannot be read at all. */
export function scriptOf(text: string): 'en' | 'si' | 'ta' | 'ar' | 'old' | 'none' {
  const part = text.slice(0, 60_000);
  const words = Math.max(1, part.split(/\s+/).length);
  const real: ['si' | 'ta' | 'ar', RegExp][] = [['si', /[\u0D80-\u0DFF]/g], ['ta', /[\u0B80-\u0BFF]/g], ['ar', /[\u0600-\u06FF]/g]];
  for (const [id, rule] of real) if (count(part, rule) > part.length * 0.2) return id;
  if (count(part, OLD) / words > 0.015 && count(part, ENGLISH) / words < 0.03) return 'old';
  return count(part, ENGLISH) / words > 0.05 ? 'en' : 'none';
}
/** "5x", "(y", "x2 + 2" and the like stay maths. In the old font, a single letter in a sentence is a Sinhala word. */
const MATHS = /^[\d\s.,()+\-−–×÷=/%:<>≤≥²³]*$/;
const isMaths = (w: string, sum: boolean) => MATHS.test(w) || (!/^([uhojiy]|\.[^\d].*|.*[;"'&^].*)$/.test(w) && /^[^a-zA-Z]*(?:[a-zA-Z][^a-zA-Z]+)*[a-zA-Z]?[^a-zA-Z]*$/.test(w) && MATHS.test(w.replace(/[a-zA-Z]/g, '')) && (sum || /\d|x/.test(w)));
/** Sinhala typed with the old font, as real Sinhala. English words and sums on the same line stay as they are. */
export function fromOldFont(text: string): string {
  return text.split('\n').map((line) => {
    // A line of English or of numbers in a Sinhala book.
    if (count(line, ENGLISH) > 1 || !/[a-zA-Z\u00a1-\u00ff]/.test(line)) return line;
    const sum = /(^|\s)[=+×÷−–](\s|$)|\d[=+×÷−–]/.test(line);
    return line.split(/(\s+)/).map((w) => (/^\s*$/.test(w) || /^(https?:|www\.)/.test(w) || isMaths(w, sum) ? w : wordFrom(w))).join('');
  }).join('\n').normalize('NFC');
}
export const hasSinhala = (text: string) => [...text.slice(0, 400)].some(isSinhala);
