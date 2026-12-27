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
const { officialPapersFrom, OFFICIAL_CATALOG_URL } = await import('../lib/papers/existing.ts');
const { GET, POST } = await import('../app/api/existing-papers/route.ts');

const body = { resources: [
  { id: 2451, title: { en: '2025 G.C.E. (O.L.) Examination' }, description: { en: 'Mathematics' }, tags: [{ categoryCode: 'YEAR', en: '2025' }], links: [{ id: 1, lable: { en: 'Paper I' }, link: { en: '/images/resources/PAPA/maths-en.pdf', si: '/images/resources/PAPA/maths-si.pdf', ta: '' } }] },
  { id: 9001, title: { en: 'Grade 9 Mathematics First Term Test 2024' }, description: { en: 'Mathematics' }, tags: [{ categoryCode: 'YEAR', en: '2024' }], links: [{ id: 2, link: { en: 'https://www.doenets.lk/images/resources/PAPA/grade9-first.pdf' } }] },
  { id: 9002, title: { en: 'Grade 9 Mathematics Third Term Test 2024' }, description: { en: 'Mathematics' }, tags: [{ categoryCode: 'YEAR', en: '2024' }], links: [{ id: 3, link: { en: 'https://example.com/not-official.pdf' } }] },
] };

test('Official catalog results keep the actual national exam metadata', () => {
  const papers = officialPapersFrom(body, { subject: 'maths', subjectName: 'Mathematics', standard: 'ol' });
  assert.equal(papers.length, 2);
  assert.equal(papers[0].year, 2025);
  assert.equal(papers[0].standard, 'ol');
  assert.equal(papers[0].subject, 'Mathematics');
  assert.equal(papers[0].grade, undefined);
  assert.equal(papers[0].term, undefined);
  assert.equal(papers[0].language, 'en');
  assert.equal(papers[1].language, 'si');
  assert.ok(papers.every((paper) => paper.publisher === 'Department of Examinations, Sri Lanka'));
  assert.deepEqual(officialPapersFrom(body, { subject: 'maths', subjectName: 'English', standard: 'ol' }), []);
});

test('School term filters require explicit grade, term and year metadata', () => {
  const papers = officialPapersFrom(body, { subject: 'maths', subjectName: 'Mathematics', standard: 'term', grade: 9, term: 'First Term', year: 2024 });
  assert.equal(papers.length, 1);
  assert.equal(papers[0].grade, 9);
  assert.equal(papers[0].year, 2024);
  assert.match(papers[0].term ?? '', /first term/i);
  assert.equal(papers[0].url, 'https://www.doenets.lk/images/resources/PAPA/grade9-first.pdf');
  assert.deepEqual(officialPapersFrom(body, { subject: 'maths', subjectName: 'Mathematics', standard: 'term', grade: 9, term: 'Third Term', year: 2024 }), []);
});

test('Only official HTTPS PDF links are returned', () => {
  const papers = officialPapersFrom(body, { subject: 'maths', subjectName: 'Mathematics', standard: 'term', grade: 9, year: 2024 });
  assert.ok(papers.every((paper) => paper.url.startsWith('https://www.doenets.lk/')));
  assert.ok(papers.every((paper) => !paper.url.includes('example.com')));
});

test('The catalog route uses the fixed official URL and returns only parsed metadata', async () => {
  const real = globalThis.fetch;
  let requested = '';
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    requested = String(input);
    assert.equal(init?.redirect, 'error');
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  try {
    const response = await GET(new Request('http://localhost/api/existing-papers?subject=maths&subjectName=Mathematics&standard=ol&year=2025'));
    assert.equal(response.status, 200);
    assert.equal(requested, OFFICIAL_CATALOG_URL);
    const result = await response.json() as { papers: { year?: number; source: string }[] };
    assert.equal(result.papers.length, 2);
    assert.ok(result.papers.every((paper) => paper.year === 2025 && paper.source === 'official-catalog'));
  } finally { globalThis.fetch = real; }
});

test('Student links retain their provenance and never gain missing term metadata', async () => {
  const response = await POST(new Request('http://localhost/api/existing-papers', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'My school paper', url: 'https://www.doenets.lk/images/resources/PAPA/student.pdf', publisher: 'My school', grade: 9, subject: 'Mathematics', standard: 'term' }) }));
  assert.equal(response.status, 200);
  const result = await response.json() as { paper: { source: string; term?: string; year?: number; url: string } };
  assert.equal(result.paper.source, 'student-supplied');
  assert.equal(result.paper.term, undefined);
  assert.equal(result.paper.year, undefined);
  assert.equal(result.paper.url, 'https://www.doenets.lk/images/resources/PAPA/student.pdf');
});

test('Student links cannot point at a local or non-HTTPS address', async () => {
  for (const url of ['https://127.0.0.1/private.pdf', 'http://www.doenets.lk/images/resources/PAPA/test.pdf']) {
    const response = await POST(new Request('http://localhost/api/existing-papers', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Private', url, publisher: 'Test' }) }));
    assert.equal(response.status, 422);
  }
});
