import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { test } from 'node:test';

// The app imports with "@/..." and without file endings. Teach Node to do the same.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes('node_modules')) return next(specifier, context);
    const base = specifier.startsWith('@/') ? path.join(root, specifier.slice(2)) : specifier.startsWith('.') && context.parentURL?.startsWith('file:') ? path.join(path.dirname(fileURLToPath(context.parentURL)), specifier) : null;
    if (base && !existsSync(base)) for (const end of ['.ts', '.tsx', '/index.ts']) if (existsSync(base + end)) return next(pathToFileURL(base + end).href, context);
    return next(base ? pathToFileURL(base).href : specifier, context);
  },
});
const { articleFrom, deepSearch, freeSearch, linesFrom, notesFrom, tavily, tidy } = await import('../lib/ai/web.ts');
const { builtInOutline } = await import('../lib/tutor/outline.ts');
const { planWish } = await import('../lib/tutor/plan-chat.ts');
const { localReply, wantsFact } = await import('../lib/tutor/helpers.ts');

const real = globalThis.fetch;
type Call = { url: string; headers: Record<string, string>; body: Record<string, unknown> };
/** No test asks the real services. */
function pretend(answer: (call: Call) => [number, unknown]): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const call = { url: String(url), headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) as Record<string, unknown> };
    calls.push(call);
    const [status, body] = answer(call);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return calls;
}
const volcano = 'A volcano is an opening in the crust of the Earth where hot rock comes out. Volcanoes often form where two plates meet.';
const results = [
  { title: 'Volcano | Britannica', url: 'https://www.britannica.com/science/volcano', content: `# Volcano\n${volcano}` },
  { title: 'Volcanoes', url: 'https://www.usgs.gov/volcanoes', content: 'The molten rock inside a volcano is called magma. It is called lava when it reaches the surface.' },
];

test('Only the sentences of a page are kept', () => {
  const text = tidy('# Volcanoes\n[Skip to content](#main)\n* **Magma** is [molten rock](https://a.org/x_(y) "Rock") under the ground.[3] [...] Lava is magma that has reached the surface\n| a | b |\n![A photo](x.jpg)\nHome\nWe use cookies to make this site better.\nThe largest one is Mauna Loa. It last erupted in the ...');
  assert.equal(text, 'Magma is molten rock under the ground.\nLava is magma that has reached the surface\nThe largest one is Mauna Loa.');
});
test('Videos, pages about something else and doubles are left out', () => {
  const page = (url: string, text = volcano) => ({ title: 'Volcano', url, text });
  const found = notesFrom([page('https://www.youtube.com/watch?v=1'), page('https://a.org/1'), page('https://b.org/1'), page('javascript:alert(1)', `${volcano} More.`), { title: 'Tax', url: 'https://c.org/tax', text: 'This office answers questions about tax and other payments to the state, every day of the week.' }], 'Tavily', 'volcanoes erupt');
  assert.deepEqual(found.sources.map((s) => s.url), ['https://a.org/1']);
  assert.match(found.notes, /^== Volcano · a\.org ==\nA volcano is/);
});
test('The search needs no key, and uses one when it is there', async () => {
  const calls = pretend(() => [200, { results }]);
  const found = await freeSearch('volcano one');
  assert.equal(found?.via, 'Tavily');
  assert.equal(found?.sources.length, 2);
  assert.equal(calls[0].headers['x-tavily-access-mode'], 'keyless');
  assert.ok(!('authorization' in calls[0].headers));
  assert.equal(calls[0].body.safe_search, true);
  await freeSearch('Volcano One');
  assert.equal(calls.length, 1, 'the same question is not sent twice');
  await tavily('volcano', 'tvly-test');
  assert.equal(calls[1].headers.authorization, 'Bearer tvly-test');
  globalThis.fetch = real;
});
test('Deep search asks both providers together and keeps pages from each', async () => {
  let active = 0;
  let simultaneous = 0;
  const calls: string[] = [];
  globalThis.fetch = (async (url: string) => {
    calls.push(String(url));
    active++;
    simultaneous = Math.max(simultaneous, active);
    await new Promise((done) => setTimeout(done, 20));
    active--;
    const tavilyCall = String(url).includes('tavily');
    const body = tavilyCall
      ? { results: [{ title: 'Volcano from Tavily', url: 'https://tavily.example/volcano', content: volcano }] }
      : { data: { web: [{ title: 'Volcano from Firecrawl', url: 'https://firecrawl.example/volcano', description: 'A volcano has a crater at the top. Lava and ash come out when it erupts. The molten rock below is called magma.' }] } };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  try {
    const found = await deepSearch('deep volcano');
    assert.equal(simultaneous, 2, 'the providers must not wait for one another');
    assert.equal(calls.length, 2);
    assert.deepEqual(new Set(found?.sources.map((s) => s.url)), new Set(['https://tavily.example/volcano', 'https://firecrawl.example/volcano']));
    await deepSearch('deep volcano');
    assert.equal(calls.length, 2, 'the deep result is cached too');
  } finally {
    globalThis.fetch = real;
  }
});
test('When one free service says it is enough, the other one is asked', async () => {
  const web = results.map(({ title, url, content }) => ({ title, url, description: content }));
  const calls = pretend(({ url }) => (url.includes('tavily') ? [429, { detail: 'hourly_cap_reached' }] : [200, { data: { web } }]));
  assert.equal((await freeSearch('volcano two'))?.via, 'Firecrawl');
  assert.equal((await freeSearch('volcano three'))?.via, 'Firecrawl');
  assert.equal(calls.filter((c) => c.url.includes('tavily')).length, 1, 'a full service is left alone for a while');
  pretend(() => [429, {}]);
  assert.equal(await freeSearch('volcano four'), null);
  globalThis.fetch = real;
});
test('Without an AI model an answer is one sentence from each website, with its name', () => {
  const { notes } = notesFrom(results.map((r) => ({ ...r, text: r.content })), 'Tavily', 'volcano');
  assert.deepEqual(linesFrom(notes, 'What is a volcano?').map((l) => l.host), ['britannica.com', 'usgs.gov']);
  assert.deepEqual(linesFrom(notes, 'Who was the first king of Kandy?'), []);
  const ask = { mode: 'study' as const, text: 'What is a volcano?', topic: 'other' as const, title: '', points: [], turn: 0, web: notes };
  assert.ok(!wantsFact(ask));
  assert.match(localReply(ask)[0].text, /A volcano is an opening .*\(britannica\.com\)/);
  assert.match(localReply({ ...ask, text: 'Where was it played?' })[0].text, /no clear answer/);
  assert.match(localReply({ ...ask, mode: 'class' as const })[0].text, /This is what I found on the web/);
  assert.match(localReply({ ...ask, mode: 'mentor' as const })[0].text, /next small step/);
  const question = planWish('What is a volcano?', [], 'Volcano', notes, 'What is a volcano?');
  assert.equal(question.add.length, 0, 'a web question does not silently add a page');
  assert.match(question.say, /britannica\.com/);
  const edit = planWish('Add a game', [], 'Volcano', notes);
  assert.equal(edit.add.length, 1, 'an edit command keeps its structured change');
  assert.ok(!/This is what I found on the web/.test(edit.say));
});
test('A question about the last one gets the newest year, from any page of a website', () => {
  const page = (n: number, text: string) => ({ title: `Page ${n}`, url: `https://en.wikipedia.org/${n}`, text });
  const { notes } = notesFrom([page(1, 'The Cricket World Cup was won by England, who hit more boundaries than New Zealand.\nIt is played every four years in one country or more.'), page(2, 'Most recently, the 2023 Cricket World Cup in India was won by Australia, who beat India.')], 'Firecrawl', 'cricket world cup');
  assert.match(linesFrom(notes, 'Who won the last cricket world cup?')[0].text, /2023.*Australia/);
});
test('In a browser a full service only looks like a lost connection, and is left alone too', async () => {
  const web = results.map(({ title, url, content }) => ({ title, url, description: content }));
  let asked = 0;
  const { freeSearch: search } = (await import(`${pathToFileURL(path.join(root, 'lib/ai/web.ts')).href}?browser`)) as { freeSearch: typeof freeSearch };
  globalThis.fetch = (async (url: string) => {
    if (String(url).includes('tavily')) { asked++; throw new TypeError('Failed to fetch'); }
    return new Response(JSON.stringify({ data: { web } }));
  }) as typeof fetch;
  assert.equal((await search('volcano five'))?.via, 'Firecrawl');
  assert.equal((await search('volcano six'))?.via, 'Firecrawl');
  assert.equal(asked, 1);
  globalThis.fetch = real;
});
test('A lesson without an AI model shows what websites say, or is made from them', () => {
  const { notes } = notesFrom(results.map((r) => ({ ...r, text: r.content })), 'Tavily', 'volcano');
  const base = { prompt: 'Volcano', pace: 'standard' as const, interactive: false, material: '', seed: 4 };
  const article = { credit: 'Wikipedia', text: `A volcano is a mountain with an opening at the top that lets hot rock out. Many people live near a volcano because the soil is good for farming.\n== How a volcano forms ==\nMagma rises inside a volcano because it is lighter than the rock around it. The volcano grows each time that lava cools on its sides.\n== Kinds of volcano ==\nA shield volcano is wide and has gentle slopes on every side. A cone volcano is steep, and it is made of ash and small stones.` };
  const page = builtInOutline({ ...base, article, web: notes }).items.find((i) => i.title === 'What other websites say');
  assert.equal(page?.points.length, 2);
  assert.match(page!.points[0], /^britannica\.com: A volcano is/);
  assert.ok(!builtInOutline({ ...base, article }).items.some((i) => i.title === 'What other websites say'));
  assert.equal(articleFrom(notes)?.credit, 'From britannica.com, usgs.gov.');
  assert.match(articleFrom(notes)!.text, /^== Volcano ==\n/);
  assert.match(JSON.stringify(builtInOutline({ ...base, web: notes }).items), /opening in the crust/);
});
