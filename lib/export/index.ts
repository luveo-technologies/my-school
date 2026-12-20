'use client';
/** Course exports. Every file is made in the browser. */
import type { Course, Scene, SlideElement, Tone } from '@/types';
import { APP_NAME } from '@/lib/config';
import { coverOf, toneOf, TONE_HEX } from '@/lib/tone';
import { isDrawn } from '@/lib/content/svg';
import { asPng, download, openImage, slug } from '@/lib/files';
import { plainText, texToPlain } from '@/lib/math/plain';
import { glyphSvg, lookOf, mix } from './looks';

export const exportJson = (c: Course) => download(`${slug(c.title)}.myschool.json`, JSON.stringify({ format: 'my-school-course', version: 1, app: APP_NAME, course: c }, null, 2), 'application/json');

const says = (s: Scene, name: (id: string) => string) =>
  s.actions.flatMap((a) => (a.type === 'SPEAK' ? [`**${name(a.role)}:** ${a.text}`] : a.type === 'DISCUSSION' || a.type === 'ROUNDTABLE_DEBATE' ? [`*${a.topic}*`, ...a.turns.map((t) => `**${name(t.role)}:** ${t.text}`)] : []));
export function toMarkdown(c: Course): string {
  const name = (id: string) => c.roles.find((r) => r.id === id)?.name ?? 'Teacher';
  const page = (s: Scene, i: number) => {
    const out = [`## ${i + 1}. ${s.title}`, ...s.points.map((p) => `- ${p}`)];
    if (s.content?.type === 'slide') for (const e of s.content.elements) { if (e.type === 'formula') out.push('', `$$${e.tex}$$`); if (e.type === 'card' && (e.title || e.text)) out.push(`- ${[e.title && `**${e.title}**`, e.text].filter(Boolean).join(': ')}`); }
    if (s.content?.type === 'quiz') s.content.questions.forEach((q, k) => out.push('', `**Question ${k + 1}.** ${q.prompt}`, ...(q.options ?? []).map((o) => `- [${q.correct?.includes(o.id) ? 'x' : ' '}] ${o.text}`), ...(q.answer ? [`Answer: ${q.answer}`] : []), `> ${q.explanation.replace(/\n/g, '\n> ')}`));
    if (s.content?.type === 'interactive') out.push('', `Challenge: ${s.content.challenge}`);
    if (s.content?.type === 'code') out.push('', `Code: ${s.content.goal}`, '', '```js', s.content.starter.trim(), '```', '', 'One good answer:', '', '```js', s.content.solution.trim(), '```');
    if (s.content?.type === 'pbl') out.push('', `Project: ${s.content.brief}`, ...(s.content.project?.quest?.levels.map((l, i) => `${i + 1}. **${l.title}**: ${l.goal}`) ?? s.content.project?.plan.map((p, i) => `${i + 1}. ${p}`) ?? []));
    const talk = says(s, name);
    if (talk.length) out.push('', '### Script', '', talk.join('\n\n'));
    return out.join('\n');
  };
  return [`# ${c.title}`, '', ...c.scenes.map(page).flatMap((p) => [p, '']), '---', `Made with ${APP_NAME}.`].join('\n');
}
export const exportMarkdown = (c: Course) => download(`${slug(c.title)}.md`, toMarkdown(c), 'text/markdown');

const SHAPES = { rect: 'roundRect', ellipse: 'ellipse', pill: 'roundRect', ring: 'donut', triangle: 'triangle', diamond: 'diamond', hexagon: 'hexagon', star: 'star5', blob: 'ellipse' } as const;
/** 1000 units wide becomes 10 inches. */
export async function toPptx(c: Course): Promise<Blob> {
  const { default: Pptx } = await import('pptxgenjs');
  const deck = new Pptx();
  deck.defineLayout({ name: 'SCHOOL', width: 10, height: 5.625 });
  deck.layout = 'SCHOOL';
  deck.title = c.title;
  deck.company = APP_NAME;
  deck.theme = { headFontFace: 'Plus Jakarta Sans', bodyFontFace: 'Plus Jakarta Sans' };
  const pt = (size: number) => Math.round(size * 0.72);
  const name = (id: string) => c.roles.find((r) => r.id === id)?.name ?? 'Teacher';
  for (const s of c.scenes) {
    const slide = deck.addSlide();
    const old = s === c.scenes[0] && s.content?.type === 'slide' && s.content.background === 'paper';
    const tone = s.content && s.content.type !== 'slide' ? TONE_HEX[toneOf(s.content)] : TONE_HEX[coverOf(c)];
    const look = lookOf(old ? 'cover' : s.content?.type === 'slide' ? s.content.background : 'paper', tone);
    const COLOUR = look.ink;
    const soft = (t: Tone) => mix(COLOUR[t], look.dark ? look.card : 'FFFFFF', look.dark ? 0.22 : 0.14);
    const png = async (name: string, colour: string) => asPng(await openImage(`data:image/svg+xml,${encodeURIComponent(glyphSvg(name, `#${colour}`))}`));
    slide.background = { color: look.back };
    // Pages without a slide of their own get the colour of their kind as a spine.
    if (s.content?.type !== 'slide') slide.addShape('rect', { x: 0, y: 0, w: 0.18, h: 5.625, fill: { color: tone } });
    const box = (e: SlideElement) => ({ x: e.x / 100, y: e.y / 100, w: Math.max(0.02, e.w / 100), h: Math.max(0.02, e.h / 100) });
    const heading = (extra: string[]) => {
      slide.addText(plainText(s.title), { x: 0.56, y: 0.35, w: 8.9, h: 0.7, fontSize: 26, bold: true, color: COLOUR.ink });
      slide.addText(extra.map((text) => ({ text: plainText(text), options: { breakLine: true } })), { x: 0.56, y: 1.15, w: 8.9, h: 4, fontSize: 14, color: COLOUR.ink, valign: 'top' });
    };
    if (s.content?.type === 'slide')
      for (const e of s.content.elements) {
        if (e.type === 'text') slide.addText(plainText(e.text), { ...box(e), fontSize: pt(e.size), bold: (e.weight ?? 400) >= 600, color: COLOUR[e.tone ?? 'ink'], align: e.align ?? 'left', valign: 'top', margin: 0, fit: 'shrink' });
        if (e.type === 'formula') slide.addText(texToPlain(e.tex), { ...box(e), fontSize: pt(e.size), color: COLOUR[e.tone ?? 'ink'], align: 'center', valign: 'middle', fontFace: 'Cambria Math', margin: 0, fit: 'shrink' });
        if (e.type === 'shape') {
          const small = Math.min(e.w, e.h) < 26;
          slide.addShape(SHAPES[e.shape], { ...box(e), fill: e.filled || small ? { color: small ? (e.tone === 'muted' ? look.line : COLOUR[e.tone]) : soft(e.tone) } : { type: 'none' }, line: e.filled || small ? undefined : { color: COLOUR[e.tone], width: 2 }, ...(e.shape === 'pill' ? { rectRadius: Math.min(e.w, e.h) / 200 } : e.shape === 'rect' ? { rectRadius: small ? 0 : 0.12 } : {}) });
        }
        if (e.type === 'line') {
          const start = e.start ?? 'tl';
          slide.addShape('line', { ...box(e), w: e.w / 100, h: e.h / 100, flipH: start[1] === 'r', flipV: start[0] === 'b', line: { color: COLOUR[e.tone], width: 3, dashType: e.dash ? 'sysDot' : 'solid', endArrowType: e.arrow ? 'triangle' : 'none', beginArrowType: e.both ? 'triangle' : 'none' } });
        }
        if (e.type === 'icon') {
          const plate = e.plate ?? 'none', k = plate === 'none' ? 1 : 0.58, side = Math.min(e.w, e.h);
          if (plate !== 'none') slide.addShape('roundRect', { ...box(e), fill: { color: plate === 'solid' ? COLOUR[e.tone] : soft(e.tone) }, rectRadius: side * 0.0028 });
          slide.addImage({ data: await png(e.name, plate === 'solid' ? (look.dark ? '10163C' : 'FFFFFF') : COLOUR[e.tone]), x: (e.x + (e.w - side * k) / 2) / 100, y: (e.y + (e.h - side * k) / 2) / 100, w: (side * k) / 100, h: (side * k) / 100, altText: e.name });
        }
        if (e.type === 'card') {
          const solid = e.look === 'solid', ink = solid ? (look.dark ? '10163C' : 'FFFFFF') : COLOUR.ink, main = solid ? ink : COLOUR[e.tone];
          if (e.look !== 'plain') slide.addShape('roundRect', { ...box(e), rectRadius: 0.17, fill: { color: solid ? COLOUR[e.tone] : e.look === 'soft' ? soft(e.tone) : look.card }, line: e.look === 'line' ? { color: COLOUR[e.tone], width: 2 } : undefined });
          const size = Math.max(17, Math.min(25, Math.sqrt(e.w * e.h) / 10.5)), pad = e.h < 90 ? 8 : 18;
          const icon = e.icon ? (e.row ? Math.min(e.h < 90 ? 38 : 60, e.h * 0.55) : Math.min(66, e.h * 0.24)) : 0;
          const words = [...(e.big ? [{ text: plainText(e.big), options: { fontSize: pt(e.title || e.text ? size * 2 : Math.min(e.h * 0.44, 72)), bold: true, color: main, breakLine: true } }] : []), ...(e.title ? [{ text: plainText(e.title), options: { fontSize: pt(size * 1.1), bold: true, color: ink, breakLine: true } }] : []), ...(e.text ? [{ text: plainText(e.text), options: { fontSize: pt(size * (e.title ? 0.94 : 1.02)), color: ink, breakLine: true } }] : [])];
          const left = e.x + pad + (e.row && icon ? icon + 14 : 0), top = e.y + pad + (!e.row && icon ? icon + 10 : 0);
          if (icon) {
            const ix = e.x + pad, iy = e.row ? e.y + (e.h - icon) / 2 : e.y + pad;
            if (!solid) slide.addShape('roundRect', { x: ix / 100, y: iy / 100, w: icon / 100, h: icon / 100, rectRadius: icon * 0.003, fill: { color: COLOUR[e.tone] } });
            slide.addImage({ data: await png(e.icon!, look.dark ? '10163C' : 'FFFFFF'), x: (ix + icon * 0.21) / 100, y: (iy + icon * 0.21) / 100, w: (icon * 0.58) / 100, h: (icon * 0.58) / 100, altText: '' });
          }
          if (words.length) slide.addText(words, { x: left / 100, y: top / 100, w: Math.max(0.2, (e.x + e.w - pad - left) / 100), h: Math.max(0.2, (e.y + e.h - pad - top) / 100), margin: 0, valign: 'middle', align: !e.title && !e.text ? 'center' : 'left', fit: 'shrink' });
          if (e.badge) slide.addText(e.badge, { shape: 'ellipse', x: (e.x - 12) / 100, y: (e.y - 14) / 100, w: 0.38, h: 0.38, fill: { color: COLOUR[e.tone] }, color: look.dark ? '10163C' : 'FFFFFF', bold: true, fontSize: 13, align: 'center', valign: 'middle', margin: 0 });
        }
        if (e.type === 'image' && e.src.startsWith('data:')) {
          const image = await openImage(e.src).catch(() => null);
          if (!image) continue;
          // The picture keeps its own shape inside its box, as it does on the page.
          const k = Math.min(e.w / image.naturalWidth, e.h / image.naturalHeight), w = image.naturalWidth * k, h = image.naturalHeight * k;
          slide.addImage({ data: isDrawn(e.src) ? asPng(image) : e.src, x: (e.x + (e.w - w) / 2) / 100, y: (e.y + (e.h - h) / 2) / 100, w: w / 100, h: h / 100, altText: e.alt });
        }
        if (e.type === 'table') slide.addTable(e.rows.map((r, i) => r.map((text) => ({ text: plainText(text), options: { bold: !i, color: COLOUR.ink, fill: { color: i ? look.card : mix(COLOUR.primary, look.card, 0.14) } } }))), { ...box(e), fontSize: 13, border: { type: 'solid', color: look.line, pt: 1 } });
        if (e.type === 'chart') slide.addChart(e.chart === 'bar' ? 'bar' : 'line', [{ name: e.yLabel ?? 'Value', labels: e.data.map((d) => d.name), values: e.data.map((d) => d.value) }], { ...box(e), chartColors: [COLOUR.primary], catAxisLabelColor: COLOUR.ink, valAxisLabelColor: COLOUR.ink, dataLabelColor: COLOUR.ink, showValue: true, catAxisTitle: e.xLabel, showCatAxisTitle: !!e.xLabel });
        if (e.type === 'code' || e.type === 'diagram') slide.addText(e.type === 'code' ? e.code : e.source, { ...box(e), fontSize: 11, fontFace: 'Consolas', color: COLOUR.ink, valign: 'top', fill: { color: look.card } });
        if (e.type === 'video' || e.type === 'audio') slide.addText(`${e.title}\n${e.src.startsWith('data:') ? '' : e.src}`, { ...box(e), fontSize: 14, color: COLOUR.primary });
      }
    else if (s.content?.type === 'quiz') heading(s.content.questions.flatMap((q, i) => [`${i + 1}. ${q.prompt}`, ...(q.options ?? []).map((o, k) => `    ${'ABCDEFGH'[k]}. ${o.text}`)]));
    else heading([...s.points, s.content?.type === 'interactive' ? `Challenge: ${s.content.challenge}` : s.content?.type === 'pbl' ? [s.content.brief, ...(s.content.project?.quest?.levels.map((l, i) => `${i + 1}. ${l.title}: ${l.goal}`) ?? [])].join('\n') : s.content?.type === 'code' ? `Code: ${s.content.goal}` : '']);
    const notes = says(s, name).join('\n').replace(/\*/g, '');
    const answers = s.content?.type === 'quiz' ? s.content.questions.map((q, i) => `${i + 1}. ${q.kind === 'short' ? q.answer : q.options?.filter((o) => q.correct?.includes(o.id)).map((o) => o.text).join(', ')}`).join('\n') : '';
    slide.addNotes(plainText([notes, answers && `Answers\n${answers}`].filter(Boolean).join('\n\n')) || ' ');
  }
  return (await deck.write({ outputType: 'blob' })) as Blob;
}
export const exportPptx = async (c: Course) => download(`${slug(c.title)}.pptx`, await toPptx(c));

export async function exportZip(c: Course) {
  const { default: Zip } = await import('jszip');
  const { offlineHtml } = await import('./offline');
  const zip = new Zip();
  const name = slug(c.title);
  zip.file(`${name}.myschool.json`, JSON.stringify({ format: 'my-school-course', version: 1, app: APP_NAME, course: c }, null, 2));
  zip.file(`${name}.html`, await offlineHtml(c));
  zip.file(`${name}.md`, toMarkdown(c));
  zip.file(`${name}.pptx`, await toPptx(c));
  const { interactiveHtml } = await import('@/lib/content/interactives');
  const { buildPage } = await import('@/lib/project/frame');
  for (const [i, s] of c.scenes.entries()) {
    if (s.content?.type === 'interactive') zip.file(`simulations/${i + 1}-${slug(s.title)}.html`, interactiveHtml(s.content.kind, false, s.content.html));
    if (s.content?.type === 'code') zip.file(`code/${i + 1}-${slug(s.title)}.html`, buildPage([{ name: 'index.html', content: s.content.page }, { name: 'script.js', content: s.content.solution }], 'file').html);
    if (s.content?.type === 'pbl') s.content.project?.files.forEach((f) => zip.file(`projects/${i + 1}-${slug(s.title)}/${f.name}`, f.content));
    if (s.content?.type === 'slide')
      for (const [k, e] of s.content.elements.entries()) {
        if (e.type !== 'image' || !e.src.startsWith('data:')) continue;
        const src = isDrawn(e.src) ? await openImage(e.src).then(asPng).catch(() => '') : e.src;
        if (src) zip.file(`images/${i + 1}-${k}.${src.slice(11, src.indexOf(';')).replace('jpeg', 'jpg')}`, src.slice(src.indexOf(',') + 1), { base64: true });
      }
  }
  zip.file('README.txt', `${c.title}\n\nMade with ${APP_NAME}.\n\nOpen ${name}.html in any browser. It works without the internet.\n`);
  download(`${name}.zip`, await zip.generateAsync({ type: 'blob' }));
}
export async function exportOffline(c: Course) {
  const { offlineHtml } = await import('./offline');
  download(`${slug(c.title)}.html`, await offlineHtml(c), 'text/html');
}
