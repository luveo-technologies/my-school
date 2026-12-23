/**
 * Reads JSON from a model, also when it is not quite right. The most common fault is a formula with single backslashes:
 * "\frac" and "\times" are read as a page break and a tab, and "\xrightarrow" makes the whole answer invalid.
 */

/** LaTeX words that begin with a letter that JSON also uses after a backslash. */
const AFTER_T = /^(?:imes|ext(?:bf|it|rm)?|heta|an|au|o|herefore|riangle|frac|op|ilde)(?![a-zA-Z])/;
const AFTER_N = /^(?:e|eq|u|abla|ot|ewline|leq|geq|i|less|otin|earrow|warrow)(?![a-zA-Z])/;

/** Rewrites one JSON value from the start of `text` so that JSON.parse can read it. It stops at the end of the value. */
export function repair(text: string): string {
  let out = '';
  let quoted = false;
  const open: string[] = [];
  const after = (i: number) => { let k = i; while (k < text.length && /\s/.test(text[k])) k++; return text[k]; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '\\') {
        const next = text[i + 1] ?? '';
        const rest = text.slice(i + 2, i + 16);
        const letter = /^[a-zA-Z]/.test(rest);
        const fine = '"\\/'.includes(next) || (next === 'u' && /^[0-9a-fA-F]{4}/.test(rest)) || ('bfr'.includes(next) && !letter) || (next === 't' && !AFTER_T.test(rest)) || (next === 'n' && !AFTER_N.test(rest));
        if (next && fine) { out += c + next; i++; } else out += '\\\\';
      } else if (c === '"') {
        const then = after(i + 1);
        if (then === undefined || ',:}]'.includes(then)) { quoted = false; out += c; } else out += '\\"';
      } else out += c === '\n' ? '\\n' : c === '\t' ? '\\t' : c < ' ' ? '' : c;
      continue;
    }
    if (c === '"') { quoted = true; out += c; continue; }
    if (c === ',' && /[}\]]/.test(after(i + 1) ?? '}')) continue;
    if (c === '{' || c === '[') open.push(c === '{' ? '}' : ']');
    if (c === '}' || c === ']') { open.pop(); out += c; if (!open.length) return out; continue; }
    out += c;
  }
  // An answer that was cut off is closed here. What was written before still counts.
  if (quoted) out += '"';
  return out.replace(/[,:]\s*$/, (m) => (m[0] === ':' ? ':null' : '')) + open.reverse().join('');
}

/** The first JSON object in an answer, or undefined. Notes of a thinking model and code fences around it do not matter. */
export function readJson(answer: string): unknown {
  const text = answer.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');
  const from = text.search(/[{[]/);
  if (from < 0) return undefined;
  try {
    return JSON.parse(repair(text.slice(from)));
  } catch {
    return undefined;
  }
}

/** Finds the objects in a text that is still arriving, on one line or on many, alone or inside a list. */
export function objectStream(): (piece: string) => Record<string, unknown>[] {
  let text = '';
  let at = 0;
  let quoted = false;
  const starts: number[] = [];
  return (piece) => {
    text += piece;
    const found: Record<string, unknown>[] = [];
    for (; at < text.length; at++) {
      const c = text[at];
      if (quoted) { if (c === '\\') at++; else if (c === '"') quoted = false; continue; }
      if (c === '"') quoted = starts.length > 0;
      else if (c === '{') starts.push(at);
      else if (c === '}' && starts.length) {
        const value = readJson(text.slice(starts.pop(), at + 1));
        if (value && typeof value === 'object' && !Array.isArray(value)) found.push(value as Record<string, unknown>);
      }
    }
    return found;
  };
}

/** The newest words a reader can already understand in an answer that is still being written. */
export function peek(text: string): string {
  const all = [...text.slice(-1600).matchAll(/"(?:title|text|say|prompt|lead|goal|brief|explanation|challenge|ask|answer)"\s*:\s*"((?:[^"\\]|\\.)*)/g)];
  const last = all.at(-1)?.[1] ?? '';
  return last.replace(/\\n/g, ' ').replace(/\\"/g, '"').replace(/\\\\/g, '\\').replace(/\$[^$]*\$?/g, '…').replace(/\s+/g, ' ').trim().slice(0, 180);
}
