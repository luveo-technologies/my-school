import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codeOf, isDrawn, pictureOf } from '../lib/content/svg.ts';
import { cut, foreign, kokoroOf, VOICES } from '../lib/voice/voices.ts';

test('a long text is cut for the voice without losing a word', () => {
  const text = `Dr. Silva has 3.5 kg of rice. "Is that enough?" she asked! ${'Leaves make sugar from light, water and air, '.repeat(12)}and that is all. ${'x'.repeat(500)} End`;
  const parts = cut(text);
  assert.ok(parts.every((p) => p.length <= 220), 'a part is too long');
  assert.equal(parts.join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
  assert.ok(parts[0].includes('3.5 kg'));
  assert.deepEqual(cut(' ...  — '), []);
});
test('only text Kokoro can read is sent to it', () => {
  for (const ok of ['Plain words, 3 × 4 = 12 and x² ≥ π', 'Café in Nuwara Eliya']) assert.equal(foreign(ok), false, ok);
  for (const no of ['ආයුබෝවන්', 'வணக்கம்', 'مرحبا', 'the word පත්‍රය']) assert.equal(foreign(no), true, no);
});
test('the server says numbers, money and short names like the browser does', async () => {
  const { plain, sounds } = await import(new URL('../server-voice/sounds.mjs', import.meta.url).href);
  assert.equal(plain('Dr. Silva paid $3.50 at 9:05 in 1985, for 1,200 g (about 1.2 kg).'), 'Doctor Silva paid 3 dollars and 50 cents at 9 oh 5 in 19 85, for 1200 g «about 1 point 2 kg».');
  assert.equal(plain('Pages 3-5 cost £1 in the 1900s'), 'Pages 3 to 5 cost 1 pound in the 19 hundreds');
  // Punctuation stays as it is; only the words between it are turned into sounds.
  assert.equal(await sounds('Stop, now!', false, async (s: string) => [`<${s}>`]), '<Stop>, <now>!');
});
test('everyone in class has a voice that exists', () => {
  assert.equal(VOICES.length, 28);
  const cast = ['teacher', 'assistant', 'curious', 'joker', 'notes', 'thinker'].map((id) => kokoroOf({ id }));
  assert.equal(new Set(cast).size, 6);
  assert.ok(cast.every((v) => VOICES.some((x) => x.id === v)));
  assert.equal(kokoroOf({ id: 'teacher', kokoro: 'gone' }), 'af_heart');
});
test('a drawing from the AI becomes a safe and complete picture', () => {
  const src = pictureOf(`Here it is: <svg viewBox='0 0 400 300' onload="go()"><script>alert(1)</script><image href="https://x.y/z.png"/><rect width='10' height='10' onclick='go()'/><use href='#a'/><use href="https://x.y#b"/><text>Salt & water සිංහල</text></svg> Bye`)!;
  assert.ok(isDrawn(src));
  const code = codeOf(src);
  assert.match(code, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*viewBox="0 0 400 300" width="800" height="600"/);
  assert.ok(!/script|onload|onclick|https:\/\/x/.test(code), code);
  assert.ok(code.includes("href='#a'") && code.includes('Salt &amp; water සිංහල'));
  assert.equal(pictureOf('I cannot draw that.'), null);
});
test('drawings on the whiteboard stay on the board', async () => {
  const { drawBoard, arrowPath } = await import('../lib/content/board.ts');
  const steps = drawBoard([{ write: ['How a leaf makes sugar', '$6CO_2 + 6H_2O$'], say: 'a' }, { flow: ['Light', 'Water comes up', 'Air goes in', 'Sugar', 'Oxygen out'], say: 'b' }, { flow: ['Rain', 'River', 'Sea', 'Cloud'], loop: true, say: 'c' }]);
  assert.equal(steps.length, 3);
  assert.ok(steps[0].clear);
  for (const { shapes } of steps) for (const s of shapes) {
    if (s.kind === 'rect') assert.ok(s.x >= 0 && s.y >= 0 && s.x + s.w <= 1000 && s.y + s.h <= 562.5, JSON.stringify(s));
    if (s.kind === 'arrow') assert.match(arrowPath(s), /^M[\d.-]+ [\d.-]+[LQ]/);
  }
  assert.ok(steps[1].shapes.filter((s) => s.kind === 'arrow').length === 4 && steps[2].shapes.filter((s) => s.kind === 'arrow').length === 4);
});
