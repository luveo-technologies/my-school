/** Pictures made with code (SVG). They are always shown through an <img>, where no script can run and nothing can be loaded from outside. */
const HEAD = 'data:image/svg+xml;base64,';
const pack = (text: string) => { let s = ''; for (const b of new TextEncoder().encode(text)) s += String.fromCharCode(b); return HEAD + btoa(s); };
export const isDrawn = (src: string) => src.startsWith(HEAD);
export const codeOf = (src: string) => new TextDecoder().decode(Uint8Array.from(atob(src.slice(HEAD.length)), (c) => c.charCodeAt(0)));

/** Takes the drawing out of an answer and makes it a safe, complete picture. Null when there is no drawing in it. */
export function pictureOf(code: string): string | null {
  const found = /<svg\b[^>]*>[\s\S]*<\/svg>/i.exec(code)?.[0];
  if (!found) return null;
  const inside = found.replace(/^<svg\b[^>]*>/i, '').replace(/<\/svg>$/i, '')
    .replace(/<(script|foreignObject|iframe|image)\b[\s\S]*?(?:<\/\1\s*>|\/>)/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*(["'])(?!#)[\s\S]*?\1/gi, '').replace(/&(?!#?\w+;)/g, '&amp;').replace(/&nbsp;/g, ' ');
  const view = /viewBox\s*=\s*["']([\d.\s,-]+)["']/i.exec(found)?.[1].trim().split(/[\s,]+/).map(Number);
  const size = (k: string) => Number(new RegExp(`\\s${k}\\s*=\\s*["']([\\d.]+)`, 'i').exec(/^<svg\b[^>]*>/i.exec(found)![0])?.[1]);
  const [x, y, w, h] = view?.length === 4 && view.every(Number.isFinite) && view[2] > 0 && view[3] > 0 ? view : [0, 0, size('width') || 400, size('height') || 400];
  return pack(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${x} ${y} ${w} ${h}" width="${w * 2}" height="${h * 2}" font-family="Inter, system-ui, 'Segoe UI', Roboto, sans-serif">${inside}</svg>`);
}
