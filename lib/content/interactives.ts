/**
 * Small simulations that run inside a locked iframe (srcDoc, scripts only).
 * They talk to the class with two messages: {type:'set', state} in, {type:'solved'} out.
 */
import type { InteractiveKind } from '@/types';
import { guardLoops } from '@/lib/project/frame';
import { labById, LABS } from './labs';

const LIGHT = { bg: '#ffffff', ink: '#141a3c', soft: '#535b7e', line: '#d9e0f4', brand: '#2747e6', tint: '#e3e9ff', amber: '#b45309', amberTint: '#fef0d3', good: '#047857', goodTint: '#e0f6ed', red: '#c2263a', panel: '#eef2fd' };
const DARK = { bg: '#151b40', ink: '#eef1ff', soft: '#a9b3dc', line: '#2d376c', brand: '#a3b5ff', tint: '#27327a', amber: '#fbc24d', amberTint: '#463512', good: '#4ade9f', goodTint: '#143d30', red: '#ff8b95', panel: '#202853' };

const CSS = `*{box-sizing:border-box}html,body{margin:0;height:100%}body>*{flex-shrink:0}body{font:16px/1.5 'Inter Variable',Inter,system-ui,sans-serif;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:14px;padding:16px;overflow:auto}
button{font:inherit;font-weight:500;font-size:15px;line-height:1;min-height:44px;padding:0 16px;border:1px solid var(--line);border-radius:9px;background:var(--bg);color:var(--ink);cursor:pointer}button:hover{background:var(--panel)}button:disabled{opacity:.45;cursor:default}button.main{background:var(--brand);border-color:var(--brand);color:var(--bg)}
button:focus-visible,input:focus-visible,[tabindex]:focus-visible{outline:3px solid var(--brand);outline-offset:2px}.row{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;align-items:center}.big{font-size:22px;font-weight:600;text-align:center;font-variant-numeric:tabular-nums}.say{min-height:26px;color:var(--soft);text-align:center;max-width:560px}.ok{color:var(--good);font-weight:600}svg,canvas{max-width:100%;touch-action:none}
label{display:flex;align-items:center;gap:10px;font-weight:500;font-variant-numeric:tabular-nums}input[type=range]{width:min(210px,46vw);accent-color:var(--brand);height:32px}`;

const JS = `const $=s=>document.querySelector(s);let done=false;const say=(t,ok)=>{const e=$('#say');e.textContent=t;e.className='say'+(ok?' ok':'')};
function solved(t){say(t,true);if(!done){done=true;parent.postMessage({source:'my-school',type:'solved'},'*')}}
const missed=(question,answer,choices)=>parent.postMessage({source:'my-school',type:'missed',question,answer,choices},'*');
addEventListener('message',e=>{if(e.data&&e.data.type==='set'&&window.apply)apply(e.data.state||{})});`;

const BODY: Record<Exclude<InteractiveKind, 'custom' | 'lab'>, string> = {
  balance: `<div class="big" id="eq"></div><svg id="s" viewBox="0 0 640 270" width="640" role="img" aria-label="Balance scale"></svg><div id="say" class="say">Both sides weigh the same.</div>
<div class="row"><button id="l1">Take 1 from left only</button><button id="b1" class="main">Take 1 from both sides</button><button id="half" class="main">Share into equal groups</button><button id="r">Start again</button></div>
<script>let a0=2,b0=3,c0=11,a,b,c,lean;function reset(){a=a0;b=b0;c=c0;lean=0;done=false;say('Both sides weigh the same.');draw()}
function draw(){const t=lean?-Math.min(9,lean*4):0;let g='';const pan=(x,items)=>'<path d="M'+(x-110)+' 0H'+(x+110)+'" stroke="var(--ink)" stroke-width="4"/>'+items;
let L='',R='';for(let i=0;i<a;i++)L+='<rect x="'+(-104+i*50)+'" y="-48" width="44" height="44" rx="6" fill="var(--tint)" stroke="var(--brand)" stroke-width="2"/><text x="'+(-82+i*50)+'" y="-19" text-anchor="middle" font-size="22" font-style="italic" fill="var(--brand)">x</text>';
const dots=(n,x0,w)=>{let o='';for(let i=0;i<n;i++)o+='<circle cx="'+(x0+(i%w)*21)+'" cy="'+(-12-Math.floor(i/w)*21)+'" r="9" fill="var(--amberTint)" stroke="var(--amber)" stroke-width="2"/>';return o};
L+=dots(b,-92+a*50,Math.max(2,5-a));R+=dots(c,-84,9);
g='<path d="M320 100L286 250H354Z" fill="var(--panel)" stroke="var(--ink)" stroke-width="3"/><g transform="rotate('+(-t)+' 320 100)"><path d="M130 100H510" stroke="var(--ink)" stroke-width="7" stroke-linecap="round"/><g transform="translate(150 96)">'+pan(0,L)+'</g><g transform="translate(490 96)">'+pan(0,R)+'</g></g>';
$('#s').innerHTML=g;$('#eq').textContent=(a===1?'x':a+'x')+(b?' + '+b:'')+(lean?'  ≠  ':'  =  ')+c;$('#b1').disabled=b<1||lean>0;$('#l1').disabled=b<1;$('#half').disabled=!(b===0&&a>1&&c%a===0&&!lean);
if(a===1&&b===0&&!lean)solved('One box weighs '+c+'. So x = '+c+'.')}
$('#b1').onclick=()=>{b--;c--;say('Fair. Both sides lost the same, so it stays level.');draw()};$('#l1').onclick=()=>{b--;lean++;say('It tipped. The two sides are not equal any more.');draw()};
$('#half').onclick=()=>{c/=a;const k=a;a=1;say('Shared into '+k+' equal groups.');draw()};$('#r').onclick=reset;
window.apply=s=>{if(s.a)a0=+s.a;if(s.b!=null)b0=+s.b;if(s.c)c0=+s.c;reset();if(s.tip){b--;lean=1;say('It tipped. The two sides are not equal any more.');draw()}};reset()</script>`,

  'line-graph': `<div class="big" id="eq"></div><canvas id="c" width="720" height="420" style="width:min(720px,100%);height:auto;border:1px solid var(--line);border-radius:10px"></canvas>
<div class="row"><label>m <input id="m" type="range" min="-5" max="5" step="0.5" value="1"><span id="mv"></span></label><label>c <input id="k" type="range" min="-5" max="5" step="1" value="0"><span id="kv"></span></label></div><div id="say" class="say">Move the sliders.</div>
<script>const P=[[0,2],[2,-2]];const cv=$('#c'),g=cv.getContext('2d'),V=n=>getComputedStyle(document.documentElement).getPropertyValue(n);const X=x=>360+x*48,Y=y=>210-y*33;
function draw(){const m=+$('#m').value,k=+$('#k').value;g.clearRect(0,0,720,420);g.lineWidth=1;g.strokeStyle=V('--line');for(let i=-7;i<=7;i++){g.beginPath();g.moveTo(X(i),0);g.lineTo(X(i),420);g.stroke()}for(let i=-6;i<=6;i++){g.beginPath();g.moveTo(0,Y(i));g.lineTo(720,Y(i));g.stroke()}
g.strokeStyle=V('--ink');g.lineWidth=2;g.beginPath();g.moveTo(0,Y(0));g.lineTo(720,Y(0));g.moveTo(X(0),0);g.lineTo(X(0),420);g.stroke();g.fillStyle=V('--soft');g.font='15px sans-serif';for(let i=-6;i<=6;i+=2){if(i){g.fillText(i,X(i)-5,Y(0)+18);g.fillText(i,X(0)+7,Y(i)+5)}}
g.strokeStyle=V('--brand');g.lineWidth=4;g.beginPath();g.moveTo(X(-8),Y(-8*m+k));g.lineTo(X(8),Y(8*m+k));g.stroke();
if(m){g.setLineDash([6,5]);g.strokeStyle=V('--good');g.lineWidth=2.5;g.beginPath();g.moveTo(X(0),Y(k));g.lineTo(X(1),Y(k));g.lineTo(X(1),Y(k+m));g.stroke();g.setLineDash([])}
let hit=0;for(const[x,y]of P){const on=Math.abs(m*x+k-y)<.01;hit+=on;g.beginPath();g.arc(X(x),Y(y),9,0,7);g.fillStyle=on?V('--good'):V('--amber');g.fill();g.fillStyle=V('--ink');g.font='600 16px sans-serif';g.fillText('('+x+', '+y+')',X(x)+14,Y(y)-10)}
$('#mv').textContent=m;$('#kv').textContent=k;$('#eq').textContent='y = '+(m===1?'':m===-1?'−':String(m).replace('-','−'))+(m?'x':'0')+(k?(k<0?' − ':' + ')+Math.abs(k):'');
if(hit===2)solved('Both points are on the line: y = −2x + 2.');else say(hit?'One point is on the line. Turn it to catch the other.':'Each step right climbs '+m+'. The line crosses the y-axis at '+k+'.')}
$('#m').oninput=$('#k').oninput=draw;window.apply=s=>{if(s.m!=null)$('#m').value=s.m;if(s.c!=null)$('#k').value=s.c;draw()};draw()</script>`,

  'mean-dots': `<div class="big" id="eq"></div><svg id="s" viewBox="0 0 600 290" width="600" role="img" aria-label="Five bars and their mean"></svg><div class="row" id="btns"></div><div id="say" class="say"></div>
<script>let v=[3,8,5,2,7];function draw(){const sum=v.reduce((a,b)=>a+b,0),mean=sum/5,y=n=>260-n*21;let h='';v.forEach((n,i)=>{const x=40+i*110;h+='<rect x="'+x+'" y="'+y(n)+'" width="76" height="'+n*21+'" rx="5" fill="var(--tint)" stroke="var(--brand)" stroke-width="2"/><text x="'+(x+38)+'" y="'+(y(n)-8)+'" text-anchor="middle" font-size="18" font-weight="600" fill="var(--ink)">'+n+'</text>'});
h+='<path d="M20 260H580" stroke="var(--ink)" stroke-width="2"/><path d="M20 '+y(mean)+'H580" stroke="var(--amber)" stroke-width="3" stroke-dasharray="8 6"/><text x="580" y="'+(y(mean)-7)+'" text-anchor="end" font-size="16" font-weight="600" fill="var(--amber)">mean '+(+mean.toFixed(2))+'</text>';
$('#s').innerHTML=h;const med=[...v].sort((a,b)=>a-b)[2];$('#eq').textContent='('+v.join(' + ')+') ÷ 5 = '+(+mean.toFixed(2));if(mean===6)solved('The mean is 6 because the total is 30.');else say('Total '+sum+'. Median '+med+'. '+(mean<6?'You need '+(30-sum)+' more in total.':'You have '+(sum-30)+' too many.'))}
v.forEach((_,i)=>{const d=document.createElement('div');d.className='row';d.style.gap='4px';for(const[s,k]of[['−',-1],['+',1]]){const b=document.createElement('button');b.textContent=s;b.style.padding='0 13px';b.setAttribute('aria-label',(k>0?'Raise':'Lower')+' bar '+(i+1));b.onclick=()=>{v[i]=Math.max(0,Math.min(11,v[i]+k));draw()};d.append(b)}$('#btns').append(d)});
window.apply=s=>{v=v.map((x,i)=>s['v'+i]!=null?+s['v'+i]:x);draw()};draw()</script>`,

  'number-line': `<div class="big">−2x &lt; 6</div><svg id="s" viewBox="0 0 640 150" width="640" role="img" aria-label="Number line"></svg>
<div class="row"><label>Circle at <input id="b" type="range" min="-6" max="6" value="0"><span id="bv"></span></label></div><div class="row"><button id="lt">x &lt; circle</button><button id="gt">x &gt; circle</button><button id="ck" class="main">Check with numbers</button></div><div id="say" class="say">Where should the circle be?</div>
<script>let b=0,d='<';const X=n=>320+n*46;let marks=[];function draw(){let h='<path d="M18 80H622" stroke="var(--ink)" stroke-width="2.5"/>';for(let i=-6;i<=6;i++)h+='<path d="M'+X(i)+' 72V88" stroke="var(--ink)" stroke-width="2"/><text x="'+X(i)+'" y="112" text-anchor="middle" font-size="16" fill="var(--soft)">'+String(i).replace('-','−')+'</text>';
h+='<path d="M'+X(b)+' 80H'+(d==='<'?22:618)+'" stroke="var(--brand)" stroke-width="7" stroke-linecap="round"/><circle cx="'+X(b)+'" cy="80" r="10" fill="var(--bg)" stroke="var(--brand)" stroke-width="4"/>';for(const[n,ok]of marks)h+='<text x="'+X(n)+'" y="50" text-anchor="middle" font-size="20" font-weight="700" fill="var('+(ok?'--good':'--red')+')">'+(ok?'✓':'✗')+'</text>';
$('#s').innerHTML=h;$('#bv').textContent=String(b).replace('-','−');$('#b').value=b;$('#lt').style.borderColor=d==='<'?'var(--brand)':'';$('#gt').style.borderColor=d==='>'?'var(--brand)':''}
const ch=()=>{marks=[];draw()};$('#b').oninput=e=>{b=+e.target.value;ch()};$('#lt').onclick=()=>{d='<';ch()};$('#gt').onclick=()=>{d='>';ch()};
$('#ck').onclick=()=>{marks=[-5,-4,-2,0,3,5].filter(n=>n!==b).map(n=>[n,(-2*n<6)===(d==='<'?n<b:n>b)]);draw();const bad=marks.find(m=>!m[1]);if(bad){const n=bad[0];say('Test x = '+n+': −2 × '+n+' = '+(-2*n)+', which is '+(-2*n<6?'less':'not less')+' than 6. Your line says the opposite.')}else if(b!==-3)say('These numbers fit, but the circle is not at the exact edge yet.');else solved('Every test works. x > −3. The sign turned because you divided by −2.')};
window.apply=s=>{if(s.bound!=null)b=+s.bound;ch()};draw()</script>`,

  'fraction-steps': `<div class="big" id="eq"></div><svg id="s" viewBox="0 0 620 210" width="620" role="img" aria-label="Two fraction bars"></svg>
<div class="row"><label>Cut each half into <input id="a" type="range" min="1" max="6" value="1"><span id="av"></span></label><label>Cut each third into <input id="b" type="range" min="1" max="6" value="1"><span id="bv"></span></label></div><div id="say" class="say"></div>
<script>function draw(){const p=+$('#a').value,q=+$('#b').value,n=2*p,m=3*q;const bar=(y,n,k,f,s)=>{let h='';for(let i=0;i<n;i++)h+='<rect x="'+(20+i*580/n)+'" y="'+y+'" width="'+580/n+'" height="66" fill="'+(i<k?f:'var(--bg)')+'" stroke="'+(i<k?s:'var(--line)')+'" stroke-width="2"/>';return h};
$('#s').innerHTML=bar(14,n,p,'var(--tint)','var(--brand)')+bar(116,m,q,'var(--amberTint)','var(--amber)');$('#av').textContent=p;$('#bv').textContent=q;const f=(a,b)=>a+'/'+b;
if(n===m){$('#eq').textContent=f(p,n)+' + '+f(q,m)+' = '+f(p+q,n);if(n===6)solved('Same-sized pieces. Now you can count them: 3 + 2 = 5 sixths.');else say('Same size, but smaller than you need. Try fewer cuts.')}else{$('#eq').textContent=f(p,n)+' + '+f(q,m)+' = ?';say('The pieces are different sizes: '+n+' in the top bar and '+m+' in the bottom bar.')}}
$('#a').oninput=$('#b').oninput=draw;window.apply=s=>{if(s.a)$('#a').value=s.a;if(s.b)$('#b').value=s.b;draw()};draw()</script>`,

  'solid-3d': `<div class="big" id="eq"></div><canvas id="c" width="640" height="340" style="width:min(640px,100%);height:auto;cursor:grab"></canvas>
<div class="row"><label>l <input id="l" type="range" min="1" max="8" value="4"><span id="lv"></span></label><label>w <input id="w" type="range" min="1" max="8" value="3"><span id="wv"></span></label><label>h <input id="h" type="range" min="1" max="8" value="2"><span id="hv"></span></label></div><div id="say" class="say"></div>
<script>const cv=$('#c'),g=cv.getContext('2d'),V=n=>getComputedStyle(document.documentElement).getPropertyValue(n);let ry=.6,rx=.45,drag=null;
function draw(){const L=+$('#l').value,W=+$('#w').value,H=+$('#h').value;$('#lv').textContent=L;$('#wv').textContent=W;$('#hv').textContent=H;g.clearRect(0,0,640,340);const u=24,pt=(x,y,z)=>{x-=L/2;y-=H/2;z-=W/2;const a=x*Math.cos(ry)+z*Math.sin(ry),b=-x*Math.sin(ry)+z*Math.cos(ry),c=y*Math.cos(rx)-b*Math.sin(rx),d=y*Math.sin(rx)+b*Math.cos(rx),k=18/(18+d);return[320+a*u*k,170-c*u*k,d]};
const F=[];const face=(o,du,dv,nu,nv,tone)=>{const at=(i,j)=>pt(...o.map((v,k)=>v+du[k]*i+dv[k]*j));const cn=[at(0,0),at(nu,0),at(nu,nv),at(0,nv)];const ar=(cn[1][0]-cn[0][0])*(cn[2][1]-cn[0][1])-(cn[1][1]-cn[0][1])*(cn[2][0]-cn[0][0]);F.push({cn,at,nu,nv,tone,z:cn.reduce((s,p)=>s+p[2],0)})};
face([0,0,0],[1,0,0],[0,1,0],L,H,.55);face([0,0,W],[1,0,0],[0,1,0],L,H,.55);face([0,0,0],[0,0,1],[0,1,0],W,H,.75);face([L,0,0],[0,0,1],[0,1,0],W,H,.75);face([0,0,0],[1,0,0],[0,0,1],L,W,1);face([0,H,0],[1,0,0],[0,0,1],L,W,1);F.sort((a,b)=>b.z-a.z);
for(const f of F){g.beginPath();f.cn.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.fillStyle=V('--bg');g.fill();g.globalAlpha=f.tone;g.fillStyle=V('--tint');g.fill();g.globalAlpha=1;g.strokeStyle=V('--brand');g.lineWidth=1;for(let i=0;i<=f.nu;i++){const a=f.at(i,0),b=f.at(i,f.nv);g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}for(let j=0;j<=f.nv;j++){const a=f.at(0,j),b=f.at(f.nu,j);g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}}
const v=L*W*H;$('#eq').textContent='V = '+L+' × '+W+' × '+H+' = '+v;if(v===60)solved('Exactly 60 cubes. h = 60 ÷ ('+L+' × '+W+') = '+H+'.');else say(L+' × '+W+' = '+L*W+' cubes in one layer, and '+H+(H>1?' layers.':' layer.'))}
cv.onpointerdown=e=>{drag=[e.clientX,e.clientY];cv.setPointerCapture(e.pointerId)};cv.onpointermove=e=>{if(!drag)return;ry+=(e.clientX-drag[0])*.01;rx=Math.max(-1.2,Math.min(1.2,rx+(e.clientY-drag[1])*.01));drag=[e.clientX,e.clientY];draw()};cv.onpointerup=()=>drag=null;for(const k of['l','w','h'])$('#'+k).oninput=draw;
window.apply=s=>{for(const k of['l','w','h'])if(s[k])$('#'+k).value=s[k];draw()};draw()</script>`,

  'order-steps': `<div class="big">x + y = 7 &nbsp;and&nbsp; 2x − y = 5</div><ol id="list" style="list-style:none;margin:0;padding:0;display:grid;gap:8px;width:min(560px,100%)"></ol><div class="row"><button id="ck" class="main">Check the order</button></div><div id="say" class="say">Use the arrows to move a step.</div>
<script>const R=['Add the equations: 3x = 12','Divide by 3: x = 4','Put x = 4 into x + y = 7','Solve: y = 3','Check in 2x − y: 8 − 3 = 5'];let o=[2,0,4,1,3],bad=-1;function draw(){$('#list').innerHTML='';o.forEach((k,i)=>{const li=document.createElement('li');li.style.cssText='display:flex;align-items:center;gap:8px;border:1px solid '+(bad===i?'var(--amber)':'var(--line)')+';background:'+(bad===i?'var(--amberTint)':'var(--panel)')+';border-radius:10px;padding:6px 6px 6px 14px';const s=document.createElement('span');s.textContent=(i+1)+'.  '+R[k];s.style.flex='1';li.append(s);for(const[t,d]of[['↑',-1],['↓',1]]){const b=document.createElement('button');b.textContent=t;b.style.padding='0 14px';b.disabled=i+d<0||i+d>4;b.setAttribute('aria-label',(d<0?'Move up: ':'Move down: ')+R[k]);b.onclick=()=>{[o[i],o[i+d]]=[o[i+d],o[i]];bad=-1;draw()};li.append(b)}$('#list').append(li)})}
$('#ck').onclick=()=>{bad=o.findIndex((k,i)=>k!==i);draw();if(bad<0)solved('That is the full method, with a check at the end.');else say('Step '+(bad+1)+' comes too early or too late.')};window.apply=()=>{};draw()</script>`,

  'match-game': `<div class="row" style="justify-content:space-between;width:min(560px,100%)"><span id="score" class="big"></span><span id="time" class="big"></span></div><div class="big" id="q" style="min-height:66px;display:grid;place-items:center;max-width:560px"></div><div id="opts" style="display:grid;gap:8px;width:min(560px,100%)"></div><div id="say" class="say">Get 5 right in 60 seconds.</div><button id="go" class="main">Start</button>
<script>const Q=[['5 more than x',['x + 5','5x','x − 5']],['3 less than x',['x − 3','3 − x','3x']],['twice x',['2x','x + 2','x²']],['x shared between 4',['x ÷ 4','4x','4 ÷ x']],['3 pens at Rs. x each',['3x','x + 3','x ÷ 3']],['2 less than double x',['2x − 2','2 − 2x','2(x − 2)']],['the sum of x and 7',['x + 7','7x','x − 7']],['half of x, plus 1',['x ÷ 2 + 1','(x + 1) ÷ 2','2x + 1']]];let n=0,left=60,i=0,timer=null,order=[];const mix=a=>a.map(v=>[Math.random(),v]).sort((p,q)=>p[0]-q[0]).map(p=>p[1]);
function show(){const[q,a]=Q[order[i%order.length]];$('#q').textContent='“'+q+'”';$('#opts').innerHTML='';for(const t of mix(a)){const b=document.createElement('button');b.textContent=t;b.style.fontSize='18px';b.onclick=()=>{if(!timer)return;if(t===a[0]){n++;say('Yes. '+q+' is '+t+'.');i++;if(n===5){clearInterval(timer);timer=null;$('#go').hidden=false;$('#go').textContent='Play again';hud();return solved('5 right with '+left+' seconds left.')}show()}else{say('Not that one. Try it with x = 10.');b.disabled=true}hud()};$('#opts').append(b)}}
function hud(){$('#score').textContent=n+' / 5';$('#time').textContent=left+' s'}$('#go').onclick=()=>{n=0;left=60;i=0;order=mix(Q.map((_,k)=>k));$('#go').hidden=true;say('Go.');clearInterval(timer);timer=setInterval(()=>{left--;hud();if(left<=0){clearInterval(timer);timer=null;say('Time is up. You got '+n+'.');$('#go').hidden=false;$('#go').textContent='Try again'}},1000);show();hud()};window.apply=()=>{};hud()</script>`,
  'word-match': `<div class="big">Match the words</div><div id="g" style="display:grid;grid-template-columns:minmax(110px,1fr) 2fr;gap:8px 12px;width:min(720px,100%)"></div><div id="say" class="say">Tap a word, then tap its meaning.</div><button id="r">Mix again</button>
<script>const P=__PAIRS__;const mix=a=>a.map(v=>[Math.random(),v]).sort((p,q)=>p[0]-q[0]).map(p=>p[1]);let pick=null,left=0;
function start(){pick=null;left=P.length;const W=mix(P.map((_,i)=>i)),M=mix(P.map((_,i)=>i));$('#g').innerHTML='';const mk=(i,t,word)=>{const b=document.createElement('button');b.textContent=t;b.dataset.i=i;b.setAttribute('aria-pressed','false');b.style.cssText='height:100%;padding:10px 12px;line-height:1.35;text-align:start;white-space:normal'+(word?';font-weight:600':';font-weight:400');b.onclick=()=>tap(b,word);$('#g').append(b);return b};
for(let k=0;k<P.length;k++){mk(W[k],P[W[k]].word,true);mk(M[k],P[M[k]].meaning,false)}say('Tap a word, then tap its meaning.')}
const paint=(b,c)=>{b.style.background=c?'var(--'+c+')':'';b.setAttribute('aria-pressed',c==='tint')};
function tap(b,word){if(!pick){pick={b,word};return paint(b,'tint')}if(pick.b===b){pick=null;return paint(b)}if(pick.word===word){paint(pick.b);pick={b,word};return paint(b,'tint')}
if(pick.b.dataset.i===b.dataset.i){for(const x of[pick.b,b]){paint(x,'goodTint');x.disabled=true;x.style.opacity=1}left--;say('Yes. '+P[b.dataset.i].word+' fits.');pick=null;if(!left)solved('All '+P.length+' matched.')}else{const a=pick.b,g=P[(word?a:b).dataset.i];missed('Which word means this? “'+g.meaning+'”',g.word,P.filter(p=>p!==g).slice(0,3).map(p=>p.word));pick=null;for(const x of[a,b]){paint(x,'amberTint');setTimeout(()=>x.disabled||paint(x),700)}say('Not that pair. Read the meaning once more.')}}
$('#r').onclick=start;window.apply=()=>{};start()</script>`,

  'word-catch': `<div class="row" style="justify-content:space-between;width:min(600px,100%)"><span id="score" class="big"></span><span id="lives" class="big"></span></div><div id="q" style="min-height:52px;display:grid;place-items:center;text-align:center;max-width:600px;font-weight:600;font-size:18px">Catch the word that fits the meaning.</div>
<div id="f" tabindex="0" role="application" aria-label="Three lanes. Use the arrow keys to move the basket." style="position:relative;width:min(600px,100%);height:270px;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--panel);touch-action:manipulation"></div><div id="say" class="say">Tap a lane or use the arrow keys.</div><button id="go" class="main">Start</button>
<script>const W=__DATA__;const F=$('#f'),mix=a=>a.map(v=>[Math.random(),v]).sort((p,q)=>p[0]-q[0]).map(p=>p[1]);let lane=1,on=false,n=0,lives=3,y=0,drop=[],i=0,order=[],last=0,rest=0;
const box=document.createElement('div');box.style.cssText='position:absolute;bottom:8px;width:29%;height:34px;border:3px solid var(--brand);border-top:0;border-radius:0 0 14px 14px;background:var(--tint);transition:left .12s';F.append(box);const put=()=>{box.style.left=(lane*33.33+2.1)+'%'};put();
const hud=()=>{$('#score').textContent=n+' / 6';$('#lives').textContent='Lives: '+lives};hud();const move=l=>{lane=Math.max(0,Math.min(2,l));put()};
F.onpointerdown=e=>{const r=F.getBoundingClientRect();move(Math.floor((e.clientX-r.left)/r.width*3))};addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(lane+(e.key==='ArrowLeft'?-1:1))}});
function wave(){drop.forEach(d=>d.el.remove());const w=W[order[i%order.length]];i++;$('#q').textContent=w.meaning;const three=mix([w,...mix(W.filter(x=>x!==w)).slice(0,2)]);y=-60;rest=0;drop=three.map((v,k)=>{const el=document.createElement('div');el.textContent=v.word;el.style.cssText='position:absolute;left:'+(k*33.33+2.1)+'%;width:29%;padding:9px 4px;text-align:center;font-weight:600;font-size:clamp(12px,3.5vw,15px);line-height:1.2;border-radius:9px;border:1px solid var(--line);background:var(--bg);overflow-wrap:anywhere';F.append(el);return{el,ok:v===w,w:v}});drop.right=w}
function stop(t,win){on=false;$('#go').hidden=false;$('#go').textContent='Play again';if(win)solved(t);else say(t)}
function land(){const got=drop[lane];drop.forEach(d=>{d.el.style.background=d.ok?'var(--goodTint)':d===got?'var(--amberTint)':'var(--bg)'});if(got.ok){n++;say('Yes. '+got.w.word+'.')}else{lives--;missed('Which word means this? “'+drop.right.meaning+'”',drop.right.word,drop.map(d=>d.w.word));say('That was “'+got.w.word+'”. The right word is “'+drop.right.word+'”.')}hud();rest=got.ok?.7:2.2;if(n===6)stop('You caught 6 words. Well done.',true);else if(!lives)stop('No lives left. You caught '+n+'. Try again.')}
function tick(t){const d=Math.min(.05,(t-last)/1000);last=t;if(on){if(rest>0){rest-=d;if(rest<=0)wave()}else{y+=(46+n*7)*d;drop.forEach(k=>k.el.style.transform='translateY('+y+'px)');if(y>196)land()}}requestAnimationFrame(tick)}requestAnimationFrame(tick);
$('#go').onclick=()=>{n=0;lives=3;i=0;order=mix(W.map((_,k)=>k));on=true;$('#go').hidden=true;hud();say('Read the meaning, then move.');wave();F.focus()};window.apply=()=>{}</script>`,

  race: `<svg id="s" viewBox="0 0 640 116" width="640" role="img" aria-label="Two runners on a track"></svg><div class="big" id="q" style="max-width:620px;font-size:18px;min-height:54px;display:grid;place-items:center">Answer to run. The other runner never stops.</div><div id="opts" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;width:min(620px,100%)"></div><div id="say" class="say"></div><button id="go" class="main">Start</button>
<script>const Q=__DATA__;const N=6,mix=a=>a.map(v=>[Math.random(),v]).sort((p,q)=>p[0]-q[0]).map(p=>p[1]);let me=0,it=0,on=false,i=0,order=[],last=0,shown=0,lock=false;
const draw=()=>{const lane=(y,p,c,t,n)=>'<path d="M30 '+y+'H590" stroke="var(--line)" stroke-width="22" stroke-linecap="round"/><circle cx="'+(30+p/N*560)+'" cy="'+y+'" r="17" fill="var('+t+')" stroke="var('+c+')" stroke-width="4"/><text x="'+(30+p/N*560)+'" y="'+(y+5)+'" text-anchor="middle" font-size="13" font-weight="700" fill="var('+c+')">'+n+'</text>';$('#s').innerHTML=lane(30,shown,'--brand','--tint','You')+lane(82,it,'--amber','--amberTint','')+'<path d="M610 8V108" stroke="var(--ink)" stroke-width="4" stroke-dasharray="8 8"/>'};
function end(t,win){on=false;$('#opts').innerHTML='';$('#q').textContent=win?'You won the race.':'The other runner was faster.';$('#go').hidden=false;$('#go').textContent='Race again';if(win)solved(t);else say(t)}
function ask(){lock=false;const k=Q[order[i%order.length]];i++;$('#q').textContent=k.q;$('#opts').innerHTML='';mix(k.o.map((t,x)=>[t,x])).forEach(([t,x])=>{const b=document.createElement('button');b.textContent=t;b.style.cssText='height:auto;min-height:46px;padding:10px 12px;line-height:1.3;white-space:normal;text-align:start';b.onclick=()=>{if(lock||!on)return;lock=true;const ok=x===k.a;b.style.background=ok?'var(--goodTint)':'var(--amberTint)';if(ok){me++;say('Right. One step forward.');if(me>=N)return end('You answered '+N+' questions before the other runner reached the end.',true)}else{say('The answer is: '+k.o[k.a]);missed(k.q,k.o[k.a],k.o)}setTimeout(()=>on&&ask(),ok?500:2600)};$('#opts').append(b)})}
function tick(t){const d=Math.min(.05,(t-last)/1000);last=t;if(on){it+=d*N/__TIME__;shown+=(me-shown)*Math.min(1,d*6);if(it>=N){it=N;end('You were '+(N-me)+' steps away. Try again.')}}else shown=me;draw();requestAnimationFrame(tick)}requestAnimationFrame(tick);
$('#go').onclick=()=>{me=it=shown=i=0;order=mix(Q.map((_,k)=>k));on=true;$('#go').hidden=true;say('Go.');ask()};window.apply=()=>{}</script>`,
};

/** AI-made pages get the same colours, buttons and helpers. A loop that never ends is stopped, and faults are reported. */
const POLICY = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:";
const HELP = `(()=>{const w=window,faults=[];let done=false,from=0;w.__tick=()=>{const now=performance.now();if(!from){from=now;queueMicrotask(()=>{from=0})}if(now-from>1500)throw new Error('This loop ran for too long.')};
w.$=s=>document.querySelector(s);w.say=(t,ok)=>{const e=document.querySelector('#say');if(e){e.textContent=t;e.className='say'+(ok?' ok':'')}};w.solved=t=>{if(t)w.say(t,true);if(!done){done=true;parent.postMessage({source:'my-school',type:'solved'},'*')}};w.missed=(question,answer,choices)=>parent.postMessage({source:'my-school',type:'missed',question:String(question),answer:String(answer),choices:Array.isArray(choices)?choices.map(String):[]},'*');
w.addEventListener('error',e=>{const text=String(e.message).replace(/^Uncaught /,'');if(faults.length<5)faults.push(text);parent.postMessage({source:'my-school',type:'fault',text},'*')});w.addEventListener('message',e=>{if(e.data&&e.data.type==='set'&&typeof w.apply==='function'&&w.apply!==Function.prototype.apply)w.apply(e.data.state||{})});
w.addEventListener('load',()=>setTimeout(()=>parent.postMessage({source:'my-school',type:'report',faults,parts:document.querySelectorAll('button,input,select,canvas,svg,[draggable],[tabindex]').length,wide:document.documentElement.scrollWidth-innerWidth},'*'),1300))})();`;
/** Keeps the styles and the body when a model sends a whole document. */
export function pageBody(html: string): string {
  const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1];
  const inner = body === undefined ? html.replace(/<!doctype[^>]*>|<\/?(html|head|body)[^>]*>|<meta[^>]*>|<title>[\s\S]*?<\/title>/gi, '') : `${(html.split(/<body/i)[0].match(/<style[^>]*>[\s\S]*?<\/style>/gi) ?? []).join('\n')}${body}`;
  return inner.replace(/<script\b[^>]*\bsrc=[^>]*>\s*<\/script>|<link\b[^>]*>/gi, '').trim();
}

export function interactiveHtml(kind: InteractiveKind, dark: boolean, data = ''): string {
  // Lessons from other apps bring whole pages with their own look. They are shown as they are.
  if (kind === 'custom' && /^\s*<(!doctype|html)/i.test(data)) return data;
  const vars = Object.entries(dark ? DARK : LIGHT).map(([k, v]) => `--${k}:${v}`).join(';');
  const head = `<!doctype html><html lang="en" style="color-scheme:${dark ? 'dark' : 'light'}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta name="viewport" content="width=device-width"><style>:root{${vars}}${CSS}</style></head><body>`;
  if (kind === 'custom') return `${head}<script>${HELP}</script>${data.replace(/(<script[^>]*>)([\s\S]*?)(<\/script>)/gi, (_, open: string, code: string, close: string) => open + guardLoops(code) + close)}</body></html>`;
  const [markup, script] = (kind === 'lab' ? (labById(data) ?? LABS[0]).body : BODY[kind]).split('<script>');
  const list = () => data.replace(/</g, '\\u003c') || '[]';
  return `${head}${markup}<script>${JS}${script.replace(/__(PAIRS|DATA)__/, list).replace('__TIME__', String(kind === 'race' && data.length > 1600 ? 95 : 75))}</body></html>`;
}
export const INTERACTIVE_NAMES: Record<InteractiveKind, string> = {
  balance: 'Balance scale',
  'line-graph': 'Straight line',
  'mean-dots': 'Moving the mean',
  'number-line': 'Number line',
  'fraction-steps': 'Fraction bars',
  'solid-3d': '3D box',
  'order-steps': 'Put the steps in order',
  'match-game': 'Words to maths game',
  'word-match': 'Match the words',
  'word-catch': 'Catch the word',
  race: 'Race',
  lab: 'Simulation',
  custom: 'Your own page',
};
