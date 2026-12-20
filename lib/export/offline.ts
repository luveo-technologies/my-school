'use client';
/** One HTML file with the whole course: slides, speech, quizzes and simulations. Opens without the internet. */
import katex from 'katex';
import type { Course, ShapeName, SlideElement, Tone } from '@/types';
import { APP_NAME } from '@/lib/config';
import { coverOf, toneOf, TONE_HEX } from '@/lib/tone';
import { interactiveHtml } from '@/lib/content/interactives';
import { guardLoops } from '@/lib/project/frame';
import { plainText, toSpeech } from '@/lib/math/plain';
import { INK, linePath, ON } from '@/components/classroom/slide-view';
import { glyphSvg, groundCss } from './looks';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** MathML needs no fonts or styles, so the file stays small. */
const tex = (t: string, block = false) => katex.renderToString(t, { output: 'mathml', throwOnError: false, displayMode: block, strict: 'ignore' });
const rich = (t: string) => t.split(/(\$[^$]+\$|\*\*[^*]+\*\*)/).map((p) => (/^\$.+\$$/.test(p) ? tex(p.slice(1, -1)) : /^\*\*/.test(p) ? `<b>${esc(p.slice(2, -2))}</b>` : esc(p).replace(/\n/g, '<br>'))).join('');
const soft = (tone: Tone) => `color-mix(in oklab, ${INK[tone]} 17%, var(--card))`;
const POINTS: Partial<Record<ShapeName, string>> = { triangle: '50,2 98,96 2,96', diamond: '50,2 98,50 50,98 2,50', hexagon: '26,5 74,5 98,50 74,95 26,95 2,50', star: '50,3 62,36 97,38 70,60 79,95 50,75 21,95 30,60 3,38 38,36' };
const u = (n: number) => `${+(n / 10).toFixed(2)}cqw`;

function element(e: SlideElement): string {
  const at = `left:${u(e.x)};top:${u(e.y)};width:${u(e.w)};height:${u(e.h)}`;
  const wrap = (body: string, cls = '', style = '') => `<div class="e ${cls}" id="${esc(e.id)}" style="${at};${style}">${body}</div>`;
  if (e.type === 'text') return wrap(rich(e.text), `t-${e.tone ?? 'ink'}`, `font-size:${u(e.size)};font-weight:${e.weight ?? 400};text-align:${e.align ?? 'start'}`);
  if (e.type === 'formula') return wrap(tex(e.tex), `f t-${e.tone ?? 'ink'}`, `font-size:${u(e.size)}`);
  if (e.type === 'shape') {
    const small = Math.min(e.w, e.h) < 26, points = POINTS[e.shape];
    const fill = small ? (e.tone === 'muted' ? 'var(--border)' : INK[e.tone]) : e.filled ? soft(e.tone) : 'none';
    if (points) return `<svg class="e" id="${esc(e.id)}" style="${at}" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${points}" fill="${fill}" stroke="${e.filled ? 'none' : INK[e.tone]}" stroke-width="1.6"/></svg>`;
    return wrap('', '', `${e.shape === 'ring' ? `border:${u(Math.min(12, e.w / 12))} solid ${soft(e.tone)}` : `background:${fill}${e.filled || small ? '' : `;border:${u(3)} solid ${INK[e.tone]}`}`};border-radius:${e.shape === 'rect' ? (small ? 0 : '1.6cqw') : e.shape === 'blob' ? '58% 42% 55% 45%/48% 56% 44% 52%' : '999px'}`);
  }
  if (e.type === 'line') return `<svg class="e" id="${esc(e.id)}" style="${at};overflow:visible" viewBox="0 0 ${Math.max(1, e.w)} ${Math.max(1, e.h)}" preserveAspectRatio="none"><defs><marker id="tip-${esc(e.id)}" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="4.6" markerHeight="4.6" orient="auto-start-reverse"><path d="M1.5 1L8 5L1.5 9" fill="none" stroke="${INK[e.tone]}" stroke-width="2" stroke-linecap="round"/></marker></defs><path d="${linePath(e)}" fill="none" stroke="${INK[e.tone]}" stroke-width="4.5" stroke-linecap="round"${e.dash ? ' stroke-dasharray="2 12"' : ''}${e.arrow ? ` marker-end="url(#tip-${esc(e.id)})"` : ''}${e.both ? ` marker-start="url(#tip-${esc(e.id)})"` : ''}/></svg>`;
  if (e.type === 'icon') {
    const plate = e.plate ?? 'none';
    return wrap(glyphSvg(e.name, 'currentColor'), `icon ${plate}`, `color:${plate === 'solid' ? ON[e.tone] : INK[e.tone]};background:${plate === 'solid' ? INK[e.tone] : plate === 'soft' ? soft(e.tone) : 'none'}`);
  }
  if (e.type === 'card') {
    const size = Math.max(17, Math.min(25, Math.sqrt(e.w * e.h) / 10.5)), small = e.h < 90, alone = !e.text && !e.title;
    const side = u(e.row ? Math.min(small ? 38 : 60, e.h * 0.55) : Math.min(66, e.h * 0.24));
    const inside = `${e.icon ? `<span class="plate" style="width:${side};height:${side}">${glyphSvg(e.icon, 'currentColor')}</span>` : ''}<div>${e.big ? `<p class="big ${e.look === 'solid' ? '' : `t-${e.tone}`}" style="font-size:${alone ? `${((Math.min(e.h * 0.44, 72) / size)).toFixed(2)}em` : '2em'}">${rich(e.big)}</p>` : ''}${e.title ? `<p class="name">${rich(e.title)}</p>` : ''}${e.text ? `<p>${rich(e.text)}</p>` : ''}</div>`;
    return `${wrap(alone && !e.big && !e.icon ? '' : inside, `slab card${e.row ? ' row' : ''}${alone ? ' alone' : ''}`, `--c:${INK[e.tone]};--on:${ON[e.tone]};font-size:${u(size)};padding:${u(small ? 8 : 18)} ${u(e.row ? 18 : 22)}`).replace('<div class', `<div data-look="${e.look}" class`)}${e.badge ? `<span class="badge" style="left:${u(e.x - 12)};top:${u(e.y - 14)};background:${INK[e.tone]};color:${ON[e.tone]}">${esc(e.badge)}</span>` : ''}`;
  }
  if (e.type === 'image') return wrap(`<img src="${esc(e.src)}" alt="${esc(e.alt)}">`);
  if (e.type === 'table') return wrap(`<table>${e.rows.map((r, i) => `<tr>${r.map((c) => (i ? `<td>${rich(c)}</td>` : `<th>${rich(c)}</th>`)).join('')}</tr>`).join('')}</table>`, '', `font-size:${u(Math.min(24, (e.h / e.rows.length) * 0.46))}`);
  if (e.type === 'chart') {
    const max = Math.max(...e.data.map((d) => d.value), 1);
    return wrap(`<div class="bars">${e.data.map((d) => `<div><b>${d.value}</b><i style="height:${(d.value / max) * 78}%"></i><span>${esc(d.name)}</span></div>`).join('')}</div>`, '', `font-size:${u(18)}`);
  }
  if ('src' in e) return wrap(`<${e.type} src="${esc(e.src)}" controls></${e.type}>`);
  return wrap(`<pre>${esc(e.type === 'code' ? e.code : e.source)}</pre>`, '', `font-size:${u(18)}`);
}
export async function offlineHtml(c: Course): Promise<string> {
  const name = (id: string) => c.roles.find((r) => r.id === id)?.name ?? 'Teacher';
  const pages = c.scenes.map((s, at) => {
    const k = s.content;
    const body = !k ? '' : k.type === 'slide' ? `<div class="slide ground ground-${!at && k.background === 'paper' ? 'cover' : k.background}">${k.elements.map(element).join('')}</div>`
      : k.type === 'quiz' ? `<div class="quiz">${k.questions.map((q, i) => `<fieldset data-right="${esc((q.correct ?? []).join(','))}"><legend>${i + 1}. ${rich(q.prompt)}</legend>${(q.options ?? []).map((o) => `<label><input type="${q.kind === 'multiple' ? 'checkbox' : 'radio'}" name="${esc(q.id)}" value="${esc(o.id)}"> ${rich(o.text)}</label>`).join('')}${q.kind === 'short' ? '<input type="text" aria-label="Your answer">' : ''}<button type="button" class="check">Check</button><div class="why" hidden><p class="mark"></p>${q.answer ? `<p>Answer: ${esc(q.answer)}</p>` : ''}<p>${rich(q.explanation)}</p></div></fieldset>`).join('')}</div>`
      : k.type === 'interactive' ? `<p class="challenge" style="background:#${TONE_HEX[toneOf(k)]}"><b>Challenge.</b> ${rich(k.challenge)}</p><iframe sandbox="allow-scripts" title="${esc(s.title)}" srcdoc="${esc(interactiveHtml(k.kind, false, k.html))}"></iframe>`
      : k.type === 'code' ? `<p class="challenge" style="background:#${TONE_HEX[toneOf(k)]}"><b>Code.</b> ${rich(k.goal)}</p><div class="code" data-page="${esc(k.page)}" data-checks="${esc(JSON.stringify(k.checks))}"><textarea spellcheck="false" aria-label="Code" rows="14">${esc(k.starter)}</textarea><button type="button" class="main">Run</button><iframe sandbox="allow-scripts" title="Your page"></iframe></div>`
      : `<div class="quiz"><h2>${esc(s.title)}</h2><p>${esc(k.brief)}</p>${k.project ? `<ol>${(k.project.quest?.levels.map((l) => `${l.title}: ${l.goal}`) ?? k.project.plan).map((p) => `<li>${esc(p)}</li>`).join('')}</ol>` : ''}</div>`;
    const lines = s.actions.flatMap((a) => (a.type === 'SPEAK' ? [{ who: name(a.role), text: a.text }] : a.type === 'DISCUSSION' || a.type === 'ROUNDTABLE_DEBATE' ? a.turns.map((t) => ({ who: name(t.role), text: t.text })) : []));
    return { title: s.title, body, lines: lines.map((l) => ({ who: l.who, html: rich(l.text), say: toSpeech(l.text) })) };
  });
  // "<" is written as an escape so no lesson text can close the script tag.
  const data = JSON.stringify(pages.map(({ title, lines }) => ({ title, lines }))).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(plainText(c.title))} · ${APP_NAME}</title><style>
:root{--tone:#${TONE_HEX[coverOf(c)]};--ink:#141a3c;--muted:#535b7e;--line:#d9e0f4;--brand:#2747e6;--paper:#fff;--foreground:#141a3c;--card:#fff;--border:#d9e0f4;--muted-foreground:#535b7e;--rule:rgb(60 90 220/.11);--brand-soft:#e3e9ff;--good-text:#047857;--warn-text:#8a3d0c;--destructive:#c02626;--color-good:#10b981;--color-warn:#f59e0b;--sky-text:#0b5f94;--sky-line:#0c86c9;--violet-text:#6431c9;--violet-line:#7a4be8;--coral-text:#b23a14;--coral-line:#e8552b;--on-tone:#fff}*{box-sizing:border-box}body{margin:0;font:16px/1.55 'Plus Jakarta Sans',Inter,system-ui,'Noto Sans Sinhala',sans-serif;color:var(--ink);background:#f7f9ff}
header{display:flex;gap:12px;align-items:center;padding:12px 16px;background:#121845;color:#fff}h1{font-size:17px;margin:0;flex:1}select,button,input[type=text]{font:inherit;margin-inline-end:8px;min-height:44px;border:1px solid var(--line);border-radius:10px;background:#fff;padding:0 14px;max-width:100%}button{cursor:pointer}button.main{background:#ffc83d;border-color:#ffc83d;color:#121845;font-weight:600}:focus-visible{outline:2px solid var(--brand);outline-offset:2px}
main{max-width:1080px;margin:0 auto;padding:16px}.page{background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}.slide{container-type:inline-size;position:relative;aspect-ratio:1000/562.5;}
${groundCss()}
.icon,.plate{display:grid;place-items:center}.icon svg{width:100%;height:100%}.icon.soft,.icon.solid{border-radius:28%}.icon.soft svg,.icon.solid svg,.plate svg{width:58%;height:58%}.plate{flex:none;border-radius:30%;background:var(--c);color:var(--on)}.slab[data-look=solid] .plate{background:color-mix(in oklab,var(--on) 20%,transparent)}.card{display:flex;flex-direction:column;justify-content:center;gap:.6em}.card.row{flex-direction:row;align-items:center;justify-content:flex-start}.card.row>div{flex:1}.card.alone{align-items:center;text-align:center}.card p{margin:0}.card .name{font-weight:700;font-size:1.08em;line-height:1.25}.card .big{font-weight:800;line-height:1.1}.badge{position:absolute;min-width:3.8cqw;height:3.8cqw;border-radius:99px;display:grid;place-items:center;font-weight:800;font-size:2cqw}
.e{position:absolute;line-height:1.38;overflow:hidden}.f{display:grid;place-items:center;white-space:nowrap}.e img,.e video{width:100%;height:100%;object-fit:contain}
.t-muted{color:var(--muted-foreground)}.t-primary{color:var(--brand)}.t-amber{color:var(--warn-text)}.t-emerald{color:var(--good-text)}.t-red{color:var(--destructive)}.t-sky{color:var(--sky-text)}.t-violet{color:var(--violet-text)}.t-coral{color:var(--coral-text)}
math{font-size:1.25em}label math,legend math{font-size:1.4em}.f math{font-size:1em}
table{width:100%;border-collapse:collapse}td,th{border:1px solid var(--line);padding:.35em .6em;text-align:start}th{background:#eef2fd}.bars{display:flex;gap:2%;height:100%;align-items:flex-end}.bars div{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;text-align:center}.bars i{background:var(--brand);border-radius:4px 4px 0 0;display:block}
.quiz{padding:20px;max-width:720px;margin:auto}fieldset{border:0;border-bottom:1px solid var(--line);padding:0 0 18px;margin:0 0 18px}legend{font-weight:600;margin-bottom:8px}label{display:flex;gap:10px;align-items:center;min-height:44px}.why{background:#f7f9ff;border-radius:10px;padding:4px 14px;margin-top:10px}.challenge{margin:0;padding:12px 16px;background:#e3e9ff}iframe{width:100%;height:480px;border:0;display:block}pre{white-space:pre-wrap;margin:0}
.code{padding:14px}.code textarea{width:100%;font:14px/1.55 ui-monospace,Consolas,monospace;border:1px solid var(--line);border-radius:10px;padding:12px;white-space:pre;overflow:auto;margin-bottom:10px}.code iframe{margin-top:12px;border:1px solid var(--line);border-radius:10px;height:360px}
.dock{display:flex;gap:12px;align-items:center;margin-top:12px;flex-wrap:wrap}.say{flex:1 1 320px;min-height:52px}.say b{color:var(--brand)}footer{padding:24px 16px;text-align:center;font-size:12px;color:var(--muted)}
.card{overflow-wrap:break-word}@media(max-width:640px){.slide{aspect-ratio:auto;padding:16px;display:grid;gap:12px}.e{position:static;width:auto!important;height:auto!important;font-size:16px!important;overflow-x:auto}#title{font-size:21px!important;font-weight:600}svg.e,.e:empty,.icon,.badge{display:none}.card{border-radius:14px;padding:14px!important}.plate{width:40px!important;height:40px!important}.card .big{font-size:26px!important}.bars{height:200px}}</style></head><body>
<header><h1>${esc(c.title)}</h1><select id="pick" aria-label="Page">${pages.map((p, i) => `<option value="${i}">${i + 1}. ${esc(p.title)}</option>`).join('')}</select></header>
<main>${pages.map((p, i) => `<section class="page" ${i ? 'hidden' : ''}>${p.body}</section>`).join('')}<div class="dock"><button id="back">Back</button><button id="play" class="main">Play</button><button id="next">Next</button><p class="say" id="say" aria-live="polite"></p></div></main>
<script>var P=${data},i=0,s=0,on=false,run=0,$=function(q){return document.querySelector(q)},pages=document.querySelectorAll('.page');
function fit(p){if(innerWidth>640)p.querySelectorAll('.slide .e').forEach(function(e){if(!e.textContent)return;var k=parseFloat(e.style.fontSize),n=0;while(k&&n++<10&&(e.scrollHeight>e.clientHeight+2||e.scrollWidth>e.clientWidth+2)){k*=.96;e.style.fontSize=k+'cqw'}})}
function stop(){run++;on=false;if(window.speechSynthesis)speechSynthesis.cancel();$('#play').textContent='Play'}
function go(n){if(n<0||n>=P.length)return;stop();pages[i].hidden=true;i=n;s=0;pages[i].hidden=false;fit(pages[i]);$('#pick').value=n;$('#say').textContent='';scrollTo(0,0)}
function step(){var me=run,l=P[i].lines[s];if(!l){stop();s=0;return}$('#say').innerHTML='<b></b> '+l.html;$('#say').querySelector('b').textContent=l.who;function next(){if(me!==run)return;s++;step()}var wait=1200+l.say.length*55;if(window.speechSynthesis&&speechSynthesis.getVoices().length&&!/[\\u0D80-\\u0DFF]/.test(l.say)){var v=new SpeechSynthesisUtterance(l.say);v.lang='en-GB';v.onend=next;v.onerror=function(){setTimeout(next,wait)};speechSynthesis.speak(v)}else setTimeout(next,wait)}
$('#play').onclick=function(){if(on)return stop();run++;on=true;this.textContent='Pause';step()};$('#back').onclick=function(){go(i-1)};$('#next').onclick=function(){go(i+1)};$('#pick').onchange=function(){go(+this.value)};
document.querySelectorAll('.check').forEach(function(b){b.onclick=function(){var f=b.parentNode,r=f.dataset.right,w=f.querySelector('.why');w.hidden=false;if(r){var got=[].map.call(f.querySelectorAll('input:checked'),function(x){return x.value}).sort().join();w.querySelector('.mark').textContent=got===r.split(',').sort().join()?'Right.':'Not this time.'}else w.querySelector('.mark').textContent='Compare your answer with this one.'}});
var guard=${guardLoops.toString().replace(/<\/script/gi, '<\\/script')};
document.querySelectorAll('.code button').forEach(function(b){b.onclick=function(){var d=b.parentNode,close='</'+'script>',code=guard(d.querySelector('textarea').value).replace(/<\\/script/gi,'<\\\\/script');d.querySelector('iframe').srcdoc='<body style="font:16px/1.55 system-ui;margin:14px">'+d.dataset.page+'<ul id="checks" style="list-style:none;padding:12px 0 0;border-top:1px solid #ddd"></ul><script>var __from=0;function __tick(){var n=performance.now();if(!__from){__from=n;queueMicrotask(function(){__from=0})}if(n-__from>1500)throw new Error("This loop ran for too long.")}onerror=function(m){var l=document.createElement("li");l.style.color="#b91c1c";l.textContent=m;document.getElementById("checks").append(l)}'+close+'<script>'+code+'\\n'+close+'<script>'+d.dataset.checks.replace(/</g,'\\\\u003c')+'.forEach(function(c){var ok=false;try{ok=(0,eval)(c.test)===true}catch(e){}var l=document.createElement("li");l.textContent=(ok?"\u2713 ":"\u2717 ")+c.label;document.getElementById("checks").append(l)})'+close}});
fit(pages[0]);document.onkeydown=function(e){if(/INPUT|SELECT|BUTTON|TEXTAREA/.test(e.target.tagName))return;if(e.key==='ArrowRight')go(i+1);if(e.key==='ArrowLeft')go(i-1);if(e.key===' '){e.preventDefault();$('#play').click()}};</script></body></html>`;
}
