/**
 * Ready-made simulations for subjects other than maths. They need no AI key and work offline.
 * Each one runs in the same sealed frame as the maths models, so `$`, `say` and `solved` are there.
 */
export interface Lab {
  id: string;
  name: string;
  /** Words in a lesson title that this simulation belongs to. */
  match: RegExp;
  challenge: string;
  tip: string;
  say: string;
  body: string;
}
const slide = (id: string, label: string, min: number, max: number, value: number, unit = '', step = 1) => `<label>${label} <input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-u="${unit}"><span style="min-width:4ch"></span></label>`;
const canvas = (label: string, h = 300) => `<canvas id="c" width="680" height="${h}" role="img" aria-label="${label}" style="width:min(680px,100%,max(300px,calc((100vh - 190px)*${(680 / h).toFixed(2)})));height:auto;border:1px solid var(--line);border-radius:10px"></canvas>`;
/** Small helpers for every simulation: colours, slider values, and a clock that calls back many times a second. */
const KIT = `const cv=$('#c'),g=cv.getContext('2d'),V=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim(),val=i=>+$('#'+i).value;
for(const i of document.querySelectorAll('input[type=range]')){const u=()=>{i.nextElementSibling.textContent=i.value+(i.dataset.u||'')};i.addEventListener('input',u);u()}
const loop=f=>{let last=performance.now();const k=t=>{const d=Math.min(.05,(t-last)/1000);last=t;f(d,t/1000);requestAnimationFrame(k)};requestAnimationFrame(k)};
const dot=(x,y,r,c,s)=>{g.beginPath();g.arc(x,y,Math.max(0,r),0,7);if(c){g.fillStyle=c;g.fill()}if(s){g.strokeStyle=s;g.lineWidth=2;g.stroke()}};
const text=(t,x,y,c,z,a)=>{g.fillStyle=c||V('--ink');g.font='500 '+(z||18)*Math.min(1.5,Math.max(1,540/(cv.clientWidth||680)))+'px system-ui,sans-serif';g.textAlign=a||'left';g.fillText(t,x,y)};window.apply=s=>{for(const k in s){const i=$('#'+k);if(i){i.value=s[k];i.dispatchEvent(new Event('input'))}}};`;
const lab = (markup: string, script: string) => `${markup}<div id="say" class="say"></div><script>${KIT}${script}</script>`;

export const LABS: Lab[] = [
  {
    id: 'photosynthesis', name: 'Plant in the light', match: /photosynth|chloroph|\bplants?\b|\blea(f|ves)\b/i,
    challenge: 'Make the plant give off 8 bubbles of oxygen every second.',
    tip: 'The plant works only as fast as the thing it has least of. Read the line under the picture.',
    say: 'This plant needs light, carbon dioxide and water. Move the sliders and watch the oxygen.',
    body: lab(`<div class="big" id="n"></div>${canvas('A plant giving off bubbles of oxygen')}<div class="row">${slide('light', 'Light', 0, 10, 9)}${slide('co', 'Carbon dioxide', 0, 10, 2)}${slide('water', 'Water', 0, 10, 4)}</div>`, `
let B=[],due=0;loop(d=>{const L=val('light'),C=val('co'),W=val('water'),r=Math.min(L,C,W);due+=r*d;while(due>1){due--;B.push({x:330+Math.random()*120-60,y:170,s:5+Math.random()*4,w:Math.random()*6})}
g.clearRect(0,0,680,300);g.fillStyle=V('--panel');g.fillRect(0,250,680,50);g.globalAlpha=.12+L*.08;dot(80,64,34,V('--amber'));g.globalAlpha=L/14;g.strokeStyle=V('--amber');g.lineWidth=3;for(let i=0;i<4;i++){g.beginPath();g.moveTo(118+i*6,84-i*14);g.lineTo(262+i*14,166-i*16);g.stroke()}g.globalAlpha=1;
g.strokeStyle=V('--good');g.lineWidth=8;g.lineCap='round';g.beginPath();g.moveTo(330,252);g.lineTo(330,150);g.stroke();g.fillStyle=V('--goodTint');g.lineWidth=3;for(const[x,y,a]of[[285,175,.4],[375,160,-.5],[295,130,.7],[368,118,-.8]]){g.save();g.translate(x,y);g.rotate(a);g.beginPath();g.ellipse(0,0,48,19,0,0,7);g.fill();g.stroke();g.restore()}
for(let i=0;i<C;i++)text('CO₂',470+(i%5)*40,60+Math.floor(i/5)*28,V('--soft'),15);for(let i=0;i<W;i++)dot(240+i*20,276,6,V('--tint'),V('--brand'));
B=B.filter(b=>b.y>-10);for(const b of B){b.y-=70*d;b.w+=d*3;dot(b.x+Math.sin(b.w)*5,b.y,b.s,V('--bg'),V('--good'))}
$('#n').textContent='Oxygen: '+r+' bubbles each second';if(r>=8)solved('It has enough of all three. One high slider alone is not enough.');else say('Held back by '+[['light',L],['carbon dioxide',C],['water',W]].filter(x=>x[1]===r).map(x=>x[0]).join(' and ')+'.')});`),
  },
  {
    id: 'particles', name: 'Ice, water, steam', match: /states? of matter|particle|\bmelt|\bboil|evaporat|water cycle|\bheat\b|temperature|\bsolids?\b|\bliquids?\b|\bgas(es)?\b/i,
    challenge: 'Turn the ice into steam. Then cool it until it is ice again.',
    tip: 'Water melts at 0 °C and boils at 100 °C. Give the particles a moment to change.',
    say: 'These circles are particles of water. Heat makes them move faster. Watch what happens at 0 and at 100 degrees.',
    body: lab(`<div class="big" id="n"></div>${canvas('Particles of water in a box')}<div class="row">${slide('t', 'Temperature', -50, 150, -30, ' °C', 5)}</div>`, `
const P=[...Array(48)].map((_,i)=>({hx:232+(i%12)*20,hy:276-Math.floor(i/12)*20,x:232+(i%12)*20,y:276-Math.floor(i/12)*20,a:Math.random()*7}));let steam=false,hold=0,was=0;
loop(d=>{const T=val('t'),s=T<0?0:T<100?1:2,v=[.6+(T+50)/50,60+T,230+T][s];g.clearRect(0,0,680,300);for(const p of P){if(s===0){p.x+=(p.hx-p.x)*4*d+(Math.random()-.5)*v;p.y+=(p.hy-p.y)*4*d+(Math.random()-.5)*v}else{p.a+=(Math.random()-.5)*(s===1?9:2)*d*6;p.x+=Math.cos(p.a)*v*d;p.y+=Math.sin(p.a)*v*d;const top=s===1?215:12;if(p.x<12||p.x>668){p.a=Math.PI-p.a;p.x=Math.max(12,Math.min(668,p.x))}if(p.y>288){p.a=-p.a;p.y=288}if(p.y<top){if(s===1)p.y+=160*d;else p.y=top;p.a=Math.abs(p.a%6.28)}}
dot(p.x,p.y,9,V(['--tint','--panel','--amberTint'][s]),V(['--brand','--good','--amber'][s]))}
$('#n').textContent=['Solid: ice','Liquid: water','Gas: steam'][s];hold=s===was?hold+d:0;was=s;if(s===2&&hold>1.2)steam=true;if(s===0&&steam&&hold>1.2)solved('The same particles were ice, water, steam and ice again. Only their movement changed.');else say(['They stay in place and shake.','They touch, but they can slide past each other.','They fly apart and fill the whole box.'][s])});`),
  },
  {
    id: 'circuit', name: 'Lamp circuit', match: /electric|circuit|current|voltage|resist|\bohm|battery|\bpower\b/i,
    challenge: 'Make the current exactly 3 A.',
    tip: 'Current is voltage divided by resistance. Which pairs of numbers give 3?',
    say: 'The battery pushes, and the resistance holds back. Find out how they decide the current.',
    body: lab(`<div class="big" id="n"></div>${canvas('A battery, a lamp and moving charges')}<div class="row">${slide('v', 'Battery', 1, 12, 4, ' V')}${slide('r', 'Resistance', 1, 12, 8, ' Ω')}</div>`, `
let off=0;const at=s=>{s=((s%1160)+1160)%1160;return s<440?[120+s,60]:s<580?[560,60+s-440]:s<1020?[560-(s-580),200]:[120,200-(s-1020)]};
loop(d=>{const v=val('v'),r=val('r'),I=v/r;off+=I*45*d;g.clearRect(0,0,680,300);g.strokeStyle=V('--ink');g.lineWidth=4;g.strokeRect(120,60,440,140);for(let i=0;i<29;i++){const[x,y]=at(off+i*40);dot(x,y,6,V('--brand'))}
g.fillStyle=V('--bg');g.fillRect(100,104,40,52);g.fillStyle=V('--ink');g.fillRect(96,108,48,6);g.fillRect(106,142,28,10);text(v+' V',64,136,V('--ink'),20,'center');
g.globalAlpha=Math.min(.85,I/7);dot(340,60,30+I*6,V('--amber'));g.globalAlpha=1;dot(340,60,26,V('--amberTint'),V('--amber'));g.beginPath();g.moveTo(326,60);g.lineTo(334,48);g.lineTo(344,72);g.lineTo(354,60);g.strokeStyle=V('--amber');g.stroke();text(r+' Ω',340,118,V('--ink'),20,'center');
$('#n').textContent='Current = '+v+' ÷ '+r+' = '+(Math.round(I*100)/100)+' A';if(I===3)solved(v+' V pushed through '+r+' Ω gives 3 A. Other pairs work too.');else say(I<3?'More push or less resistance makes the current bigger.':'Too much. Less push or more resistance makes it smaller.')});`),
  },
  {
    id: 'orbit', name: 'Launch a moon', match: /solar system|planet|\borbit|gravit|\bmoon|\bspace\b|satellite|jupiter|saturn|\bmars\b|universe|astronom|\bsun\b/i,
    challenge: 'Launch a moon that goes all the way around the planet.',
    tip: 'Too slow, and gravity pulls it down. Too fast, and it leaves. Try a speed in the middle.',
    say: 'Gravity always pulls the moon towards the planet. Choose its sideways speed, then launch it.',
    body: lab(`<div class="big" id="n">Ready to launch</div>${canvas('A planet and a moon', 380)}<div class="row">${slide('s', 'Speed', 2, 14, 3)}<button id="go" class="main">Launch</button></div>`, `
let m=null,path=[],turn=0;const start=()=>{const s=val('s');m={x:0,y:-105,vx:s,vy:0,s};path=[];turn=0;done=false;$('#n').textContent='Flying at speed '+s};$('#go').onclick=start;say('Pick a speed and press Launch.');
const end=(t,h)=>{$('#n').textContent=h;say(t);m=null};loop(d=>{for(let k=0;m&&k<12;k++){const h=d*14/12,r=Math.hypot(m.x,m.y),a=-6720/(r*r*r),o=Math.atan2(m.y,m.x);m.vx+=a*m.x*h;m.vy+=a*m.y*h;m.x+=m.vx*h;m.y+=m.vy*h;let q=Math.atan2(m.y,m.x)-o;if(q>3)q-=6.2832;if(q<-3)q+=6.2832;turn+=q;const R=Math.hypot(m.x,m.y);if(R<34)end('It was too slow to miss the planet. Try more speed.','It fell down');else if(R>1500)end('It was too fast for gravity to turn it round. Try less speed.','It flew away');else if(Math.abs(turn)>6.2832&&!done){$('#n').textContent='In orbit';solved('It keeps falling towards the planet and keeps missing it. That is an orbit.')}}
if(m){path.push([m.x,m.y]);if(path.length>900)path.shift()}g.clearRect(0,0,680,380);const far=m?Math.max(150,Math.hypot(m.x,m.y)):150,z=Math.max(.35,Math.min(1,170/far));g.save();g.translate(340,190);g.scale(z,z);g.strokeStyle=V('--brand');g.lineWidth=2/z;g.beginPath();path.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke();dot(0,0,32,V('--goodTint'),V('--good'));if(m)dot(m.x,m.y,9,V('--amber'));else dot(0,-105,9,V('--amberTint'),V('--amber'));g.restore()});`),
  },
  {
    id: 'ecosystem', name: 'Rabbits and foxes', match: /ecosystem|food (chain|web)|predator|\bprey\b|population|habitat|biodivers|ecolog|environment|extinct/i,
    challenge: 'Choose a start where rabbits and foxes both live for 60 months.',
    tip: 'Too many foxes eat every rabbit, and then the foxes starve. Start with fewer foxes.',
    say: 'Foxes eat rabbits, and rabbits eat grass. Choose how many of each you start with, and run the years.',
    body: lab(`<div class="big" id="n"></div>${canvas('Two lines: rabbits and foxes over time')}<div class="row">${slide('r', 'Rabbits', 10, 150, 60, '', 10)}${slide('f', 'Foxes', 0, 60, 50, '', 5)}<button id="go" class="main">Run</button></div>`, `
let R=[],F=[],run=false,wait=0;const go=()=>{R=[val('r')];F=[val('f')];run=true;done=false;say('Running…')};$('#go').onclick=go;R=[60];F=[50];say('Press Run and watch both lines.');
const month=()=>{let r=R.at(-1),f=F.at(-1);for(let k=0;k<10;k++){const eat=.022*r*f;r+=(.55*r*(1-r/200)-eat)/10;f+=(.13*eat-.28*f)/10}if(r<2)r=0;if(f<1)f=0;R.push(r);F.push(f);if(!r||!f){run=false;say(!r&&F[0]?'The rabbits are gone, so the foxes will starve.':!f&&F[0]?'The foxes ran out of food and are gone.':'With no foxes, the rabbits eat the grass alone. Both animals must live.')}else if(R.length>60){run=false;solved('Both live. When rabbits go up, foxes follow a little later.')}};
loop(d=>{if(run){wait+=d;while(run&&wait>.07){wait-=.07;month()}}g.clearRect(0,0,680,300);g.strokeStyle=V('--line');g.lineWidth=1;for(let i=1;i<4;i++){g.beginPath();g.moveTo(40,280-i*62);g.lineTo(670,280-i*62);g.stroke();text(i*50,34,285-i*62,V('--soft'),14,'right')}const line=(A,c)=>{g.strokeStyle=c;g.lineWidth=4;g.beginPath();A.forEach((v,i)=>{const x=40+i*10.4,y=280-v*1.24;i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke();dot(40+(A.length-1)*10.4,280-A.at(-1)*1.24,6,c)};line(R,V('--good'));line(F,V('--amber'));
$('#n').textContent='Rabbits '+Math.round(R.at(-1))+', foxes '+Math.round(F.at(-1))+', month '+(R.length-1)});`),
  },
  {
    id: 'volcano', name: 'Inside a volcano', match: /volcan|erupt|magma|\blava\b/i,
    challenge: 'Make an explosion. Then make a quiet flow of lava.',
    tip: 'Thick magma keeps the gas inside until it bursts. Runny magma lets the gas out.',
    say: 'Two things decide how a volcano erupts: how much gas is inside, and how thick the magma is.',
    body: lab(`<div class="big" id="n">Ready</div>${canvas('A volcano cut in half')}<div class="row">${slide('gas', 'Gas', 1, 10, 5)}${slide('thick', 'Thickness', 1, 10, 5)}<button id="go" class="main">Erupt</button></div>`, `
let P=[],left=0,kind='',seen={};$('#go').onclick=()=>{const q=val('gas')*val('thick');kind=q>=45?'boom':q<=15?'flow':'mid';left=2.4;P=[];seen[kind]=1;$('#n').textContent={boom:'Explosive eruption',flow:'Quiet lava flow',mid:'Small bursts'}[kind];if(seen.boom&&seen.flow)solved('Thick magma and much gas explode. Runny magma with little gas flows.');else say({boom:'The gas could not get out, so it burst. Now make a quiet flow.',flow:'The gas escaped easily, so lava just runs out. Now make an explosion.',mid:'In between. Move both sliders the same way.'}[kind])};say('Set the gas and the thickness, then press Erupt.');
loop(d=>{if(left>0){left-=d;const n=kind==='boom'?7:kind==='mid'?3:2;for(let i=0;i<n;i++){const v=kind==='boom'?230+Math.random()*190:kind==='mid'?120+Math.random()*70:26,a=kind==='flow'?(Math.random()<.5?2.75:.4):Math.PI/2+(Math.random()-.5)*(kind==='boom'?1.5:.7);P.push({x:340+Math.random()*20-10,y:92,vx:Math.cos(a)*v,vy:-Math.sin(a)*v,t:0,ash:kind==='boom'&&Math.random()<.5})}}
g.clearRect(0,0,680,300);g.fillStyle=V('--panel');g.strokeStyle=V('--ink');g.lineWidth=3;g.beginPath();g.moveTo(110,300);g.lineTo(318,90);g.lineTo(362,90);g.lineTo(570,300);g.closePath();g.fill();g.stroke();g.fillStyle=V('--red');g.globalAlpha=.75;g.fillRect(331,92,18,130);g.beginPath();g.ellipse(340,250,82,36,0,0,7);g.fill();g.globalAlpha=1;for(let i=0;i<val('gas');i++)dot(280+(i*37)%120,238+(i*17)%28,4,V('--bg'));
P=P.filter(p=>p.t<5&&p.y<305);for(const p of P){p.t+=d;if(kind==='flow'){const s=p.vx<0?-1:1;p.x+=s*42*d;p.y=Math.max(p.y,90+Math.max(0,Math.abs(p.x-340)-22)*1.01)}else{p.vy+=(p.ash?30:190)*d;p.x+=p.vx*d;p.y+=p.vy*d}g.globalAlpha=p.ash?.5:1;dot(p.x,p.y,p.ash?9+p.t*5:6,V(p.ash?'--soft':'--red'))}g.globalAlpha=1});`),
  },
  {
    id: 'binary', name: 'Eight switches', match: /computer|binary|\bbits?\b|\bbytes?\b|\bmemory\b|programming|\bdata\b|digital|software|hardware|\bict\b/i,
    challenge: 'Switch on the bits that make 77, the code for the letter M.',
    tip: 'Start with the biggest number that fits: 64. How much is left?',
    say: 'A computer keeps everything as switches that are on or off. Eight of them make one byte.',
    body: lab(`<div class="big" id="n"></div><canvas id="c" width="1" height="1" hidden></canvas><div id="b" style="display:grid;grid-template-columns:repeat(8,minmax(36px,68px));gap:6px;justify-content:center;width:100%"></div>`, `
const N=[128,64,32,16,8,4,2,1],on=N.map(()=>0);function draw(){const s=N.reduce((a,n,i)=>a+n*on[i],0);$('#n').textContent=on.join('')+' = '+s;const ch=s>32&&s<127?' The letter code '+s+' is “'+String.fromCharCode(s)+'”.':'';[...$('#b').children].forEach((b,i)=>{b.setAttribute('aria-pressed',!!on[i]);b.style.background=on[i]?'var(--tint)':'';b.style.borderColor=on[i]?'var(--brand)':'';b.lastChild.textContent=on[i]});if(s===77)solved('64 + 8 + 4 + 1 = 77. A computer keeps the letter M as 01001101.');else say(s<77?'You need '+(77-s)+' more.'+ch:'That is '+(s-77)+' too many.'+ch)}
N.forEach((n,i)=>{const b=document.createElement('button');b.style.cssText='display:grid;gap:8px;place-items:center;padding:12px 0;font-size:15px';b.setAttribute('aria-label',n);b.innerHTML='<span style="color:var(--soft)">'+n+'</span><b style="font-size:22px">0</b>';b.onclick=()=>{on[i]=on[i]?0:1;draw()};$('#b').append(b)});draw();`),
  },
  {
    id: 'market', name: 'Mango stall', match: /\bmarkets?\b|supply|demand|econom|\bprice|\btrade\b|business|\bmoney\b|commerce|inflation/i,
    challenge: 'Find the price where every mango is sold and nobody goes home without one.',
    tip: 'A high price brings many mangoes and few buyers. A low price does the opposite.',
    say: 'You set the price of a mango. Farmers and buyers both react to it.',
    body: lab(`<div class="big" id="n"></div>${canvas('Two bars: mangoes and buyers')}<div class="row">${slide('p', 'Price: Rs.', 20, 110, 90, '', 5)}</div>`, `
function draw(){const p=val('p'),D=Math.max(0,120-p),S=Math.max(0,Math.round(p*1.5-30));g.clearRect(0,0,680,300);const bar=(y,n,c,k,t)=>{text(t+': '+n,30,y-10,V('--ink'),19);g.fillStyle=V(c);g.strokeStyle=V(k);g.lineWidth=2;g.fillRect(30,y,n*4.4,56);g.strokeRect(30,y,n*4.4,56)};bar(56,S,'--amberTint','--amber','Mangoes for sale');bar(176,D,'--tint','--brand','People who want one');const x=30+Math.min(S,D)*4.4;g.setLineDash([6,6]);g.strokeStyle=V('--soft');g.beginPath();g.moveTo(x,30);g.lineTo(x,250);g.stroke();g.setLineDash([]);
$('#n').textContent='Rs. '+p+' for each mango';if(S===D)solved('At Rs. '+p+' the two sides meet. This is called the equilibrium price.');else say(S>D?(S-D)+' mangoes are left over. What should happen to the price?':(D-S)+' people get no mango. What should happen to the price?')}$('#p').addEventListener('input',draw);draw();`),
  },
  {
    id: 'election', name: 'Votes into seats', match: /democra|election|\bvot(e|es|ing)\b|parliament|government|constitution|\bcitizen|politic/i,
    challenge: 'Make a council where no party has more than half, but Blue and Gold together do.',
    tip: 'There are 10 seats. More than half means 6. Give no party more than 5.',
    say: 'Ten seats are shared by votes. Change the votes and see who can decide alone, and who needs a partner.',
    body: lab(`<div class="big" id="n"></div>${canvas('Ten council seats', 220)}<div class="row">${slide('a', 'Blue votes', 0, 100, 80, '', 5)}${slide('b', 'Gold votes', 0, 100, 15, '', 5)}${slide('d', 'Green votes', 0, 100, 25, '', 5)}</div>`, `
function draw(){const v=[val('a'),val('b'),val('d')],t=v[0]+v[1]+v[2];g.clearRect(0,0,680,220);if(!t){$('#n').textContent='No votes yet';return say('Give at least one party some votes.')}const q=v.map(x=>x*10/t),s=q.map(Math.floor);let left=10-s[0]-s[1]-s[2];q.map((x,i)=>[x-Math.floor(x),i]).sort((x,y)=>y[0]-x[0]).slice(0,left).forEach(x=>s[x[1]]++);
const col=[['--tint','--brand'],['--amberTint','--amber'],['--goodTint','--good']];let k=0;s.forEach((n,p)=>{for(let i=0;i<n;i++,k++){const a=Math.PI*(1-(k+.5)/10);dot(340+Math.cos(a)*230,200-Math.sin(a)*165,26,V(col[p][0]),V(col[p][1]))}});text('6 seats decide',340,190,V('--soft'),18,'center');$('#n').textContent='Blue '+s[0]+', Gold '+s[1]+', Green '+s[2];
const big=s.findIndex(n=>n>5);if(big>=0)say(['Blue','Gold','Green'][big]+' has more than half and can decide alone.');else if(s[0]+s[1]>5)solved('Blue and Gold must agree with each other. That is called a coalition.');else say('No party can decide alone. Blue and Gold together have '+(s[0]+s[1])+'. They need 6.')}for(const i of['a','b','d'])$('#'+i).addEventListener('input',draw);draw();`),
  },
  {
    id: 'wave', name: 'Draw a sound', match: /\bsounds?\b|\bwaves?\b|frequency|\bmusic\b|\bpitch\b|hearing|\blight wave/i,
    challenge: 'Make a sound that is high but quiet. Press Listen to hear it.',
    tip: 'More waves in the same space means higher. Smaller waves means quieter.',
    say: 'A sound is a wave. Its height is how loud it is, and how close the waves are is how high it sounds.',
    body: lab(`<div class="big" id="n"></div>${canvas('A sound wave', 240)}<div class="row">${slide('h', 'Loudness', 1, 10, 8)}${slide('f', 'Waves', 1, 12, 3)}<button id="go" class="main">Listen</button></div>`, `
let ac=null,ph=0;$('#go').onclick=()=>{ac=ac||new AudioContext();const o=ac.createOscillator(),v=ac.createGain(),n=ac.currentTime;o.frequency.value=110+val('f')*70;v.gain.setValueAtTime(val('h')*.03,n);v.gain.exponentialRampToValueAtTime(.0001,n+1.1);o.connect(v).connect(ac.destination);o.start();o.stop(n+1.2);if(val('f')>=8&&val('h')<=3)solved('Close waves sound high. Small waves sound quiet. The two do not depend on each other.');else say('That was '+(val('f')>=8?'high':'low')+' and '+(val('h')<=3?'quiet':'loud')+'.')};say('Change the wave, then press Listen.');
loop(d=>{ph+=d*2;const h=val('h')*10,f=val('f');g.clearRect(0,0,680,240);g.strokeStyle=V('--line');g.lineWidth=1;g.beginPath();g.moveTo(0,120);g.lineTo(680,120);g.stroke();g.strokeStyle=V('--brand');g.lineWidth=4;g.beginPath();for(let x=0;x<=680;x+=3){const y=120-Math.sin(x/680*f*6.2832-ph)*h;x?g.lineTo(x,y):g.moveTo(x,y)}g.stroke();$('#n').textContent=(110+f*70)+' waves each second'});`),
  },
  {
    id: 'throw', name: 'Throw a ball', match: /\bforces?\b|\bmotion\b|newton|\bspeed\b|velocity|accelerat|projectile|physics|\benergy\b|cricket|\bsports?\b/i,
    challenge: 'Throw the ball into the basket, 40 metres away.',
    tip: 'Speed and angle work together. At about 45 degrees a throw goes farthest.',
    say: 'Once the ball leaves your hand, only gravity pulls on it. Choose a speed and an angle.',
    body: lab(`<div class="big" id="n">The basket is 40 m away</div>${canvas('A ball and a basket')}<div class="row">${slide('v', 'Speed', 5, 30, 14, ' m/s')}${slide('a', 'Angle', 10, 80, 30, '°', 5)}<button id="go" class="main">Throw</button></div>`, `
let b=null,path=[],old=[];const X=x=>30+x*11,Y=y=>270-y*11;$('#go').onclick=()=>{const a=val('a')*Math.PI/180,v=val('v');old=path;path=[];b={x:0,y:0,vx:v*Math.cos(a),vy:v*Math.sin(a)}};say('Set the speed and the angle, then press Throw.');
loop(d=>{if(b){for(let i=0;b&&i<4;i++){const h=d*1.6/4;b.x+=b.vx*h;b.y+=b.vy*h-4.9*h*h;b.vy-=9.8*h;path.push([b.x,b.y]);if(b.y<=0){const x=Math.round(b.x*10)/10;$('#n').textContent='It landed at '+x+' m';if(Math.abs(x-40)<=1.6)solved('In the basket. Can you find another angle that also works?');else say(x<40?(Math.round((40-x)*10)/10)+' m too short.':(Math.round((x-40)*10)/10)+' m too far.');b=null}}}
g.clearRect(0,0,680,300);g.strokeStyle=V('--ink');g.lineWidth=2;g.beginPath();g.moveTo(0,270);g.lineTo(680,270);g.stroke();for(let m=0;m<=50;m+=10)text(m+' m',X(m),292,V('--soft'),14,'center');g.fillStyle=V('--amberTint');g.strokeStyle=V('--amber');g.lineWidth=3;g.fillRect(X(40)-18,246,36,24);g.strokeRect(X(40)-18,246,36,24);const ln=(p,c,w)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();p.forEach((q,i)=>i?g.lineTo(X(q[0]),Y(q[1])):g.moveTo(X(q[0]),Y(q[1])));g.stroke()};ln(old,V('--line'),3);ln(path,V('--brand'),3);const e=b||{x:path.length?path.at(-1)[0]:0,y:0};dot(X(e.x),Y(Math.max(0,e.y))-7,8,V('--brand'))});`),
  },
  {
    id: 'acid', name: 'Acid and base', match: /\bacids?\b|\bbases?\b|\balkali|\bph\b|neutrali|chemical reaction|chemical equation|chemistry/i,
    challenge: 'Bring the acid to exactly pH 7. A drop of base is stronger than a drop of acid.',
    tip: 'A base drop adds 3 and an acid drop takes 2 away. How can you move by 1?',
    say: 'This glass holds an acid. A base makes it weaker. Try to end in the middle, where it is neutral.',
    body: lab(`<div class="big" id="n"></div>${canvas('A glass with a coloured liquid')}<div class="row"><button id="up" class="main">Add a drop of base</button><button id="dn">Add a drop of acid</button><button id="re">New glass</button></div>`, `
let p=3,drop=null,start=3;const C=['#c62828','#d84315','#ef6c00','#f9a825','#fdd835','#c0ca33','#7cb342','#43a047','#26a69a','#0097a7','#1976d2','#303f9f','#512da8','#6a1b9a','#4a148c'];const show=()=>{$('#n').textContent='pH '+p+(p<7?', an acid':p>7?', a base':', neutral');$('#up').disabled=p+3>14;$('#dn').disabled=p-2<0;if(p===7)solved('Neutral. The acid and the base cancelled each other and made water and a salt.');else say(p<7?(7-p)+' below neutral.':(p-7)+' above neutral.')};
$('#up').onclick=()=>{p+=3;drop={y:20,c:C[13]};show()};$('#dn').onclick=()=>{p-=2;drop={y:20,c:C[1]};show()};$('#re').onclick=()=>{done=false;start=start%6+1;p=start;show()};show();
loop((d,t)=>{g.clearRect(0,0,680,300);if(drop){drop.y+=260*d;dot(340,drop.y,9,drop.c);if(drop.y>130)drop=null}g.fillStyle=C[p];g.globalAlpha=.75;g.beginPath();g.moveTo(262,130+Math.sin(t*2)*2);g.lineTo(418,130-Math.sin(t*2)*2);g.lineTo(408,262);g.lineTo(272,262);g.closePath();g.fill();g.globalAlpha=1;g.strokeStyle=V('--ink');g.lineWidth=4;g.beginPath();g.moveTo(256,70);g.lineTo(270,264);g.lineTo(410,264);g.lineTo(424,70);g.stroke();for(let i=0;i<15;i++){g.fillStyle=C[i];g.fillRect(40+i*40,282,40,12);if(i===p){g.strokeStyle=V('--ink');g.lineWidth=3;g.strokeRect(40+i*40,278,40,18)}}});`),
  },
  {
    id: 'heart', name: 'Heart at work', match: /\bheart\b(?! of\b)|\bblood\b|circulat|exercise|\bhealth\b|human body|\bpulse\b|fitness/i,
    challenge: 'Run until the heart beats 120 times a minute. Then rest until it is back under 80.',
    tip: 'The heart does not change at once. Give it time to speed up and slow down.',
    say: 'Muscles that work need more oxygen, so the heart pumps faster. Change the effort and watch the pulse.',
    body: lab(`<div class="big" id="n"></div>${canvas('A beating heart and a pulse line')}<div class="row">${slide('e', 'Effort', 0, 10, 0)}</div>`, `
let r=70,ph=0,T=[],high=false;loop(d=>{const e=val('e'),want=68+e*11;r+=(want-r)*d*.45;ph+=d*r/60;const k=ph%1,beat=k<.12?k/.12:k<.3?1-(k-.12)/.18:0;T.push(k<.05?-34*k/.05:k<.1?-34+80*(k-.05)/.05:k<.16?46-46*(k-.1)/.06:0);if(T.length>330)T.shift();g.clearRect(0,0,680,300);g.save();g.translate(150,150);const z=1+beat*.13;g.scale(z,z);g.fillStyle=V('--red');g.globalAlpha=.85;g.beginPath();g.moveTo(0,66);g.bezierCurveTo(-110,-14,-62,-88,0,-34);g.bezierCurveTo(62,-88,110,-14,0,66);g.fill();g.restore();g.strokeStyle=V('--brand');g.lineWidth=3;g.beginPath();T.forEach((y,i)=>{const x=310+i*1.08;i?g.lineTo(x,150-y):g.moveTo(x,150-y)});g.stroke();
$('#n').textContent=Math.round(r)+' beats each minute';if(r>=120)high=true;if(high&&r<80)solved('It went up to carry more oxygen, then came down again. A fit heart comes down faster.');else say(high?'Good. Now rest and wait.':e>4?'The muscles ask for more oxygen.':'The body is resting.')});`),
  },
];
/** The simulation that belongs to a lesson, or null when none fits. A wrong one would only confuse. */
export const labFor = (title: string): Lab | null => {
  const found = LABS.flatMap((l) => { const m = title.match(l.match); return m ? [{ l, at: m.index! }] : []; });
  return found.sort((a, b) => a.at - b.at)[0]?.l ?? null;
};
export const labById = (id: string) => LABS.find((l) => l.id === id);
