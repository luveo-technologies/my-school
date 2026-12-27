import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { test } from 'node:test';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true };
    if (context.parentURL?.includes('node_modules')) return next(specifier, context);
    const base = specifier.startsWith('@/') ? path.join(root, specifier.slice(2)) : specifier.startsWith('.') && context.parentURL?.startsWith('file:') ? path.join(path.dirname(fileURLToPath(context.parentURL)), specifier) : null;
    if (base && !existsSync(base)) for (const end of ['.ts', '.tsx', '/index.ts']) if (existsSync(base + end)) return next(pathToFileURL(base + end).href, context);
    return next(base ? pathToFileURL(base).href : specifier, context);
  },
});
const { booksFrom, listTextbooks, pdfLinksFrom } = await import('../lib/school/textbooks.ts');

test('Official catalog entries are read without accepting arbitrary links', () => {
  const html = `<a class="SelectSyllabuss" bookId="1370" bookName="Mathematics Part I">Mathematics Part I</a><a class="SelectSyllabuss" bookId="x" bookName="Bad">Bad</a><a href="https://example.com/not-a-book.pdf">Other</a>`;
  assert.deepEqual(booksFrom(html), [{ id: '1370', name: 'Mathematics Part I' }]);
  assert.deepEqual(pdfLinksFrom('<a class="SelectChapter" href="/Administrator/Books/1370.pdf">PDF</a>'), ['http://www.edupub.gov.lk/Administrator/Books/1370.pdf']);
  assert.deepEqual(pdfLinksFrom('<a class="SelectChapter" href="javascript:alert(1)">Bad</a>'), []);
});

test('Catalog search uses the requested grade and medium and filters by subject', async () => {
  const real = globalThis.fetch;
  let body = '';
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    body = String(init.body);
    return new Response(`<a class="SelectSyllabuss" bookId="1370" bookName="Mathematics Part I">Maths</a><a class="SelectSyllabuss" bookId="1560" bookName="English Pupils Book">English</a>`, { status: 200 });
  }) as typeof fetch;
  try {
    const found = await listTextbooks({ grade: 9, language: 'en', subject: 'maths', subjectName: 'Mathematics' });
    assert.deepEqual(found, [{ id: '1370', name: 'Mathematics Part I', grade: 9, language: 'en', subject: 'maths' }]);
    const sent = new URLSearchParams(body);
    assert.equal(sent.get('BookGrade'), '9');
    assert.equal(sent.get('BookLanguage'), '1');
  } finally { globalThis.fetch = real; }
});

test('A display name or another subject cannot override the selected subject', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = (async () => new Response(`<a class="SelectSyllabuss" bookId="1370" bookName="Mathematics Part I">Maths</a><a class="SelectSyllabuss" bookId="1560" bookName="English Pupils Book">English</a>`)) as typeof fetch;
  try {
    assert.deepEqual(await listTextbooks({ grade: 9, language: 'en', subject: 'maths', subjectName: 'English' }), []);
    assert.deepEqual(await listTextbooks({ grade: 9, language: 'en', subject: 'other', subjectName: 'Mathematics' }), []);
    assert.deepEqual((await listTextbooks({ grade: 9, language: 'en', subject: 'maths', subjectName: 'Mathematics' })).map((book) => book.id), ['1370']);
  } finally { globalThis.fetch = real; }
});

test('Numeric publisher entities and Tamil subject names are decoded and matched', async () => {
  const html = '<a class="SelectSyllabuss" bookId="517" bookName="&#2965;&#2979;&#3007;&#2980;&#2990;&#3021;">கணிதம்</a>';
  assert.deepEqual(booksFrom(html), [{ id: '517', name: 'கணிதம்' }]);
  const real = globalThis.fetch;
  globalThis.fetch = (async () => new Response(html)) as typeof fetch;
  try {
    const found = await listTextbooks({ grade: 9, language: 'ta', subject: 'maths', subjectName: 'Mathematics' });
    assert.deepEqual(found.map((book) => book.id), ['517']);
    assert.equal(found[0].language, 'ta');
  } finally { globalThis.fetch = real; }
});

test('A language is required instead of being inferred', async () => {
  await assert.rejects(() => listTextbooks({ grade: 9, language: '', subject: 'maths' }), /valid grade and language/);
});
