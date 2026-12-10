/** Turns project files into one sealed page. The page cannot use the network, cookies or storage. */
import type { Project, ProjectCheck } from '@/types';

/** Adds a time check to every loop, so a loop that never ends gives a message and not a frozen tab. */
export function guardLoops(code: string): string {
  let out = '';
  let i = 0;
  let last = '';
  const skip = (): string | null => {
    const two = code.slice(i, i + 2);
    const c = code[i];
    let end = -1;
    if (two === '//') end = code.indexOf('\n', i);
    else if (two === '/*') { end = code.indexOf('*/', i); if (end >= 0) end += 2; } else if (c === '"' || c === "'" || c === '`') {
      end = i + 1;
      while (end < code.length && code[end] !== c) end += code[end] === '\\' ? 2 : 1;
      end += 1;
    } else return null;
    if (end < 0) end = code.length;
    const part = code.slice(i, end);
    i = end;
    return part;
  };
  while (i < code.length) {
    const quiet = skip();
    if (quiet !== null) { out += quiet; last = ' '; continue; }
    const word = /[\w$.]/.test(last) ? null : /^(?:for|while)\b/.exec(code.slice(i, i + 6));
    if (!word) {
      last = code[i];
      out += code[i++];
      continue;
    }
    out += word[0];
    i += word[0].length;
    last = ' ';
    while (/\s/.test(code[i] ?? '')) out += code[i++];
    if (code[i] !== '(') continue;
    for (let depth = 0; i < code.length; ) {
      const inner = skip();
      if (inner !== null) { out += inner; continue; }
      if (code[i] === '(') depth++;
      if (code[i] === ')') depth--;
      out += code[i++];
      if (!depth) break;
    }
    const gap = /^\s*/.exec(code.slice(i))![0];
    if (code[i + gap.length] === '{') { out += `${gap}{__tick();`; i += gap.length + 1; }
  }
  return out;
}

const POLICY = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:";
const BRIDGE = (run: string) => `
const __send = (m) => parent.postMessage({ source: 'my-school-project', run: ${JSON.stringify(run)}, ...m }, '*');
const __show = (v) => { try { return typeof v === 'string' ? v : v instanceof Error ? v.message : typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v); } catch { return String(v); } };
for (const kind of ['log', 'info', 'warn', 'error']) console[kind] = (...a) => __send({ type: 'log', kind: kind === 'info' ? 'log' : kind, text: a.map(__show).join(' ').slice(0, 2000) });
let __from = 0;
function __tick() { const now = performance.now(); if (!__from) { __from = now; queueMicrotask(() => { __from = 0; }); } if (now - __from > 1500) throw new Error('This loop ran for too long. Does it ever stop?'); }
window.addEventListener('error', (e) => __send({ type: 'log', kind: 'error', text: String(e.message).replace(/^Uncaught /, ''), line: e.lineno }));
window.addEventListener('unhandledrejection', (e) => __send({ type: 'log', kind: 'error', text: __show(e.reason) }));
window.addEventListener('message', (e) => {
  if (e.source !== parent || !e.data || e.data.type !== 'check') return;
  const results = e.data.checks.map(({ id, test }) => { try { return { id, ok: (0, eval)(test) === true }; } catch (error) { return { id, ok: false, why: __show(error) }; } });
  __send({ type: 'checked', results });
});
window.addEventListener('load', () => __send({ type: 'ready' }));`.trim();

const read = (files: Project['files'], name: string) => files.find((f) => f.name === name)?.content ?? '';
/** Gives the page and the number of lines before the student's script, so error lines match the editor. */
export function buildPage(files: Project['files'], run: string): { html: string; before: number } {
  const body = read(files, 'index.html').replace(/<script\b[^>]*\bsrc=[^>]*>\s*<\/script>/gi, '').replace(/<link\b[^>]*stylesheet[^>]*>/gi, '');
  const safe = (js: string) => js.replace(/<\/script/gi, '<\\/script');
  const head = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta name="viewport" content="width=device-width"><style>${read(files, 'style.css').replace(/<\/style/gi, '')}</style><script>${BRIDGE(run)}</script></head><body>\n${body}\n<script>`;
  return { html: `${head}${safe(guardLoops(read(files, 'script.js')))}\n</script></body></html>`, before: head.split('\n').length - 1 };
}
export interface CheckResult { id: string; ok: boolean; why?: string }
export type FrameMessage = { source: 'my-school-project'; run: string } & ({ type: 'ready' } | { type: 'log'; kind: 'log' | 'warn' | 'error'; text: string; line?: number } | { type: 'checked'; results: CheckResult[] });
export const askChecks = (checks: ProjectCheck[]) => ({ type: 'check', checks: checks.map(({ id, test }) => ({ id, test })) });
