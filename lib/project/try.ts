'use client';
/** Runs an AI-made page in a hidden sealed frame first. A student should never be the one who finds out that it is broken. */
import type { Project, ProjectPlan, Scene } from '@/types';
import { interactiveHtml } from '@/lib/content/interactives';
import { codeOf } from '@/lib/content/svg';
import { askChecks, buildPage, type CheckResult } from './frame';

function inFrame<T>(html: string, ms: number, hear: (data: Record<string, unknown>, frame: Window) => T | undefined, late: T): Promise<T> {
  return new Promise((resolve) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.inert = true;
    // On the screen but invisible: browsers slow down frames that are outside the window.
    frame.style.cssText = 'position:fixed;inset-inline-start:0;bottom:0;width:360px;height:640px;opacity:0;pointer-events:none;border:0;z-index:-1';
    const end = (value: T) => { clearTimeout(timer); removeEventListener('message', on); frame.remove(); resolve(value); };
    const on = (e: MessageEvent) => {
      if (e.source !== frame.contentWindow || !e.data) return;
      const value = hear(e.data as Record<string, unknown>, frame.contentWindow!);
      if (value !== undefined) end(value);
    };
    const timer = setTimeout(() => end(late), ms);
    addEventListener('message', on);
    frame.srcdoc = html;
    document.body.append(frame);
  });
}
/** Runs the checks on some files. Gives the results and any error of the script. */
export function tryFiles(files: Project['files'], checks: Project['checks']): Promise<{ results: CheckResult[]; error: string }> {
  let error = '';
  const none = checks.map((c) => ({ id: c.id, ok: false, why: 'The page did not answer.' }));
  return inFrame(buildPage(files, 'try').html, 7000, (m, frame) => {
    if (m.type === 'log' && m.kind === 'error') error ||= String(m.text);
    if (m.type === 'ready') frame.postMessage(askChecks(checks), '*');
    return m.type === 'checked' ? { results: m.results as CheckResult[], error } : undefined;
  }, { results: none, error: 'The page did not answer.' });
}
async function faultInCode(files: (script: string) => Project['files'], starter: string, solution: string, checks: Project['checks']): Promise<string | null> {
  const good = await tryFiles(files(solution), checks);
  if (good.error) return `Your solution stops with this error: ${good.error}`;
  const bad = good.results.filter((r) => !r.ok);
  if (bad.length) return `With your own solution these checks are not true: ${bad.map((r) => `"${checks.find((c) => c.id === r.id)?.test}"${r.why ? ` (${r.why})` : ''}`).join('; ')}. Fix the checks or the solution.`;
  const first = await tryFiles(files(starter), checks);
  if (first.error) return `Your starter code stops with this error before the student changes anything: ${first.error}`;
  if (first.results.every((r) => r.ok)) return 'Every check is already true with the starter code, so there is nothing to do.';
  return null;
}
/** What is wrong with an AI-made page, in words the model can use, or null when it works. */
export async function faultIn(scene: Scene): Promise<string | null> {
  const c = scene.content;
  if (c?.type === 'interactive' && c.kind === 'custom')
    return inFrame<string | null>(interactiveHtml('custom', false, c.html), 7000, (m) => {
      if (m.type !== 'report') return undefined;
      const faults = m.faults as string[];
      if (faults.length) return `The page stops with this error: ${faults.join('; ')}`;
      if (!Number(m.parts)) return 'There is nothing on the page that the student can use.';
      return Number(m.wide) > 24 ? `At 360 px wide the page is ${Number(m.wide)} px too wide. Make it fit.` : null;
    }, 'The page did not finish loading. Look for a loop that never ends.');
  if (c?.type === 'code') return faultInCode((script) => [{ name: 'index.html', content: c.page }, { name: 'script.js', content: script }], c.starter, c.solution, c.checks);
  const plan = c?.type === 'pbl' ? (c.project as (ProjectPlan & { solution?: string }) | undefined) : undefined;
  if (plan?.solution) return faultInCode((script) => plan.files.map((f) => (f.name === 'script.js' ? { ...f, content: script } : f)), plan.files.find((f) => f.name === 'script.js')!.content, plan.solution, plan.checks);
  return null;
}
/** Reads the labels where they really land. Text widths depend on the font of this device, so only a browser can tell. */
const MEASURE = `addEventListener('load',()=>{const s=document.querySelector('svg'),v=s.getBoundingClientRect(),k=400/v.width,f=[];
const T=[...s.querySelectorAll('text')].map(e=>{const b=e.getBoundingClientRect();return{t:e.textContent.trim().slice(0,40),l:b.left-v.left,r:b.right-v.left,a:b.top-v.top,b:b.bottom-v.top}}).filter(x=>x.t&&x.r>x.l);
for(const x of T){if(x.l<-2||x.r>v.width+2||x.a<-2||x.b>v.height+2)f.push('The label "'+x.t+'" is cut off at the edge.');if((x.b-x.a)*k<12)f.push('The label "'+x.t+'" is too small to read.')}
T.forEach((x,i)=>T.slice(i+1).forEach(y=>{const w=Math.min(x.r,y.r)-Math.max(x.l,y.l),h=Math.min(x.b,y.b)-Math.max(x.a,y.a);if(w>4&&h>Math.min(x.b-x.a,y.b-y.a)*.35)f.push('The labels "'+x.t+'" and "'+y.t+'" lie on top of each other.')}));
if(s.querySelectorAll('path,rect,circle,ellipse,line,polyline,polygon,use').length<3)f.push('There is almost nothing in the picture.');
parent.postMessage({type:'drawn',faults:f.slice(0,8)},'*')})`;
/** What is wrong with a picture made with code. `broken` means that nothing can be shown at all. */
export async function faultInPicture(src: string): Promise<{ broken: boolean; why: string } | null> {
  const code = codeOf(src);
  const bad = new DOMParser().parseFromString(code, 'image/svg+xml').querySelector('parsererror');
  if (bad) return { broken: true, why: `The SVG is not valid XML: ${bad.textContent?.replace(/\s+/g, ' ').slice(0, 300)}` };
  const html = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'"><style>body{margin:0}svg{display:block;width:360px;height:auto;overflow:hidden}</style>${code}<script>${MEASURE}</script>`;
  const faults = await inFrame<string[] | null>(html, 5000, (m) => (m.type === 'drawn' ? (m.faults as string[]) : undefined), null);
  if (!faults) return { broken: true, why: 'The picture did not open.' };
  return faults.length ? { broken: false, why: faults.join(' ') } : null;
}
/** What the model gets back when it has to change a page. */
export function sourceOf(scene: Scene): string {
  const c = scene.content;
  if (c?.type === 'interactive') return JSON.stringify({ title: scene.title, html: c.html, challenge: c.challenge, tip: c.tip });
  if (c?.type === 'code') return JSON.stringify({ title: scene.title, goal: c.goal, page: c.page, starter: c.starter, solution: c.solution, checks: c.checks, hints: c.hints });
  if (c?.type === 'pbl' && c.project) return JSON.stringify(c.project);
  return '';
}
