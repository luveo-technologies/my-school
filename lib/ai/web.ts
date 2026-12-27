/**
 * Web search without a key. Tavily and Firecrawl both let anyone ask for free and limit how often one internet address may do it:
 * Tavily for some minutes, Firecrawl by the day. The student's browser asks first, so students do not use up one limit on the server.
 */
import { lessonSearchText } from '@/lib/tutor/cleanup';

export interface Found {
  sources: { title: string; url: string }[];
  /** What the pages say: a "== Page title · website ==" line for each page with its sentences under it. */
  notes: string;
  /** Who found it. */
  via: 'Tavily' | 'Firecrawl' | 'Google' | 'Wikipedia' | '';
}
export interface WebPage { title: string; url: string; text: string }

/** Videos, chats and pages behind a login. There is nothing to read for a lesson. */
const NOT = ['youtube.com', 'tiktok.com', 'facebook.com', 'instagram.com', 'pinterest.com', 'x.com', 'twitter.com', 'reddit.com', 'quora.com', 'scribd.com', 'coursehero.com', 'chegg.com', 'brainly.com', 'studocu.com', 'slideshare.net', 'alamy.com', 'shutterstock.com', 'istockphoto.com', 'gettyimages.com', 'dreamstime.com', 'mauritius-images.com', 'amazon.com', 'ebay.com'];
/** Sites that are good for school. They come first when they have the topic. The rest of the web is searched too. */
const GOOD = ['en.wikipedia.org', 'simple.wikipedia.org', 'britannica.com', 'bbc.co.uk', 'khanacademy.org', 'nationalgeographic.com', 'nationalgeographic.org', 'nasa.gov', 'usgs.gov', 'noaa.gov', 'who.int', 'openstax.org', 'libretexts.org', 'ck12.org', 'mathsisfun.com', 'physicsclassroom.com', 'worldhistory.org', 'nie.lk', 'gov.lk'];
export const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const on = (list: string[], host: string) => list.some((d) => host === d || host.endsWith(`.${d}`));

const FEW = new Set('all and any are but can did for had has her him his how its new not now one our out see the was who why you last latest newest recent current today about after also because before between could does from have here into like made make many more most much other over people should some such than that their them then there these they this those very what when where which while will with would your grade lesson course class explain tell teach me please pls hello hi hey want need learn understand including'.split(' '));
const wordsInText = (text: string) => text.toLowerCase().match(/[\p{L}\p{M}\u200d\d]+/gu) ?? [];
/** A small stemmer for ordinary plurals, without turning different subjects into the same word. */
const stem = (w: string) => w.toLowerCase().replace(/ies$/, 'y').replace(/oes$/, 'o').replace(/(?:ches|shes|sses|xes|zes)$/, (m) => m.slice(0, -2)).replace(/s$/, '').slice(0, 24);
/** The subject words of a question, after its polite request and extra-page wishes are removed. */
const wanted = (ask: string) => [...new Set((lessonSearchText(ask).toLowerCase().match(/[\p{L}\p{M}\u200d\d]{3,}/gu) ?? []).filter((w) => !FEW.has(w)).map(stem))];
const mentions = (text: string, term: string) => wordsInText(text).filter((w) => stem(w) === term).length;
/** A page must talk about the requested subject, not merely contain one related word. */
const relevantPage = (title: string, text: string, want: string[]) => {
  if (!want.length) return true;
  const titleHits = want.filter((w) => mentions(title, w) > 0).length;
  const textHits = want.filter((w) => mentions(text, w) > 0).length;
  if (!textHits) return false;
  if (want.length === 1) return titleHits > 0 || mentions(text, want[0]) >= 2;
  return titleHits > 0 || textHits / want.length >= 0.5;
};

const JUNK = /\b(cookies?|subscribe|newsletter|sign (up|in)|log ?in|advert\w*|all rights reserved|privacy policy|share this|click here|read more|skip to|powered by|ask ai|edit this page|download (the )?pdf)\b/i;
/** The sentences of a page, without headings, links, tables, menus and buttons. */
export function tidy(text: string): string {
  const seen = new Set<string>();
  return text
    .replace(/<[^>\n]{1,200}>/g, ' ')
    .replace(/\\+([_*[\]()#+.!|~-])/g, '$1')
    .replace(/\[(?:\.{3}|…)\]/g, '\n')
    .replace(/\[(?:\d+|[a-z]|note \d+|citation needed|edit)\]/gi, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\((?:[^()\s]|\([^)]*\)|\s"[^"]*")*\)/g, '$1')
    .replace(/\*\*|__|`/g, '')
    .replace(/(\p{Ll}{2}[.!?])(?=\p{Lu}\p{Ll})/gu, '$1 ')
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•+>]|\d{1,2}[.)])\s+/, '').replace(/(^|[\s(])[_*]+(?=\S)|(?<=\S)[_*]+(?=[\s).,;:]|$)/g, '$1').replace(/\s+/g, ' ').trim().replace(/^(?:short answer|quick answer|answer|definition|summary|key takeaways?|tl;dr)\s*:\s*/i, ''))
    // Search services cut long sentences off. The part after the last full stop is no use to anyone.
    .map((line) => (/(?:\.{3}|…)$/.test(line) ? line.replace(/(?:^|(?<=[.!?]\s))[^.!?]*(?:\.{3}|…)$/, '').trim() || line.replace(/\s*(?:\.{3}|…)$/, '') : line))
    .filter((line) => {
      const key = line.toLowerCase();
      const good = !/^#|^={2,}|^\|/.test(line) && line.split('|').length < 3 && line.split(' ').length >= 5 && /\p{L}{3}/u.test(line) && !(line.length < 160 && JUNK.test(line)) && !seen.has(key);
      seen.add(key);
      return good;
    })
    .join('\n');
}
/** Up to six pages from different places, each short enough that all of them fit. Pages without any word of the question are left out. */
export function notesFrom(pages: WebPage[], via: Found['via'], query = ''): Found {
  const kept: WebPage[] = [];
  const want = wanted(query);
  for (const p of pages) {
    const host = hostOf(p.url);
    const text = tidy(p.text);
    // Two addresses of the same page have the same words.
    if (!/^https?:/.test(p.url) || !host || on(NOT, host) || text.length < 80 || !relevantPage(p.title, text, want) || kept.some((k) => k.url === p.url || k.text.slice(0, 80) === text.slice(0, 80) || (k.title.split(' - ')[0] === p.title.split(' - ')[0] && hostOf(k.url) === host))) continue;
    const end = text.slice(0, 1500).search(/[.!?][^.!?]*$/);
    kept.push({ title: p.title.replace(/\s+/g, ' ').replace(/=+/g, ' ').trim().slice(0, 100) || host, url: p.url, text: text.length > 1500 && end > 400 ? text.slice(0, end + 1) : text.slice(0, 1500) });
    if (kept.length === 6) break;
  }
  return { sources: kept.map(({ title, url }) => ({ title, url })), notes: kept.map((p) => `== ${p.title} · ${hostOf(p.url)} ==\n${p.text}`).join('\n').slice(0, 8000), via: kept.length ? via : '' };
}

async function post(url: string, body: unknown, headers: Record<string, string> = {}, signal?: AbortSignal) {
  const stop = new AbortController();
  const end = () => stop.abort();
  const limit = setTimeout(end, 9000);
  signal?.addEventListener('abort', end);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: stop.signal });
    if (!r.ok) throw Object.assign(new Error(`The search service answered with error ${r.status}.`), { status: r.status });
    return await r.json();
  } finally {
    clearTimeout(limit);
    signal?.removeEventListener('abort', end);
  }
}
type FreeResult = { via: Found['via']; pages: WebPage[] };
type FreeService = [string, () => Promise<FreeResult>, number];

/** With a key the owner's limit counts, without one the free limit of this internet address. */
async function tavilyPages(query: string, key: string | undefined, signal?: AbortSignal): Promise<WebPage[]> {
  const { results = [] } = (await post('https://api.tavily.com/search', { query, max_results: 12, safe_search: true, exclude_domains: NOT, include_domains: GOOD, include_domains_mode: 'prefer' }, key ? { authorization: `Bearer ${key}` } : { 'x-tavily-access-mode': 'keyless' }, signal)) as { results?: { title: string; url: string; content: string }[] };
  return results.map((x) => ({ title: x.title ?? '', url: x.url, text: x.content ?? '' }));
}
export async function tavily(query: string, key?: string, signal?: AbortSignal): Promise<Found> {
  return notesFrom(await tavilyPages(query, key, signal), 'Tavily', query);
}
async function firecrawlPages(query: string, signal?: AbortSignal): Promise<WebPage[]> {
  const { data } = (await post('https://api.firecrawl.dev/v2/search', { query, limit: 12 }, {}, signal)) as { data?: { web?: { title?: string; url: string; description?: string }[] } };
  return (data?.web ?? []).map((x) => ({ title: x.title ?? '', url: x.url, text: x.description ?? '' }));
}
const kept = new Map<string, Found>();
/** A service that said "enough for now" is left alone for a while. */
const rest: Record<string, number> = {};
function servicesFor(query: string, signal?: AbortSignal): FreeService[] {
  const services: FreeService[] = [
    ['tavily', async () => ({ via: 'Tavily', pages: await tavilyPages(query, undefined, signal) }), 10],
    ['firecrawl', async () => ({ via: 'Firecrawl', pages: await firecrawlPages(query, signal) }), 30],
  ];
  // Firecrawl finds far more pages in Sinhala, Tamil and Arabic.
  if (/[\u0600-\u06ff\u0b80-\u0bff\u0d80-\u0dff]/.test(query)) services.reverse();
  return services;
}
function failed(name: string, error: unknown, minutes: number, silent: string[], signal?: AbortSignal) {
  signal?.throwIfAborted();
  const { status } = error as { status?: number };
  if (!status) silent.push(name);
  else if ([401, 402, 403, 429, 432, 433].includes(status)) rest[name] = Date.now() + minutes * 60_000;
}
function save(key: string, found: Found): Found {
  kept.set(key, found);
  if (kept.size > 60) kept.delete(kept.keys().next().value!);
  return found;
}
/** Alternate the providers, so the six-page limit does not hide every result from one of them. */
function interleave(groups: WebPage[][]): WebPage[] {
  const length = Math.max(0, ...groups.map((g) => g.length));
  return Array.from({ length }, (_, i) => groups.flatMap((g) => g[i] ? [g[i]] : [])).flat();
}
async function searchFree(query: string, signal: AbortSignal | undefined, deep: boolean): Promise<Found | null> {
  // Keep the shallow and deep caches separate: a deep request can add sources to a shallow one.
  const key = `${deep ? 'deep' : 'free'}:${query.toLowerCase()}`;
  if (kept.has(key)) return kept.get(key)!;
  const services = servicesFor(query, signal);
  if (deep) {
    const active = services.filter(([name]) => (rest[name] ?? 0) <= Date.now());
    const settled = await Promise.allSettled(active.map(([, ask]) => ask()));
    const groups: FreeResult[] = [];
    const silent: string[] = [];
    settled.forEach((result, i) => {
      const [name, , minutes] = active[i];
      if (result.status === 'rejected') failed(name, result.reason, minutes, silent, signal);
      else groups.push(result.value);
    });
    if (silent.length && groups.some((g) => g.pages.length)) for (const name of silent) rest[name] = Date.now() + 10 * 60_000;
    const found = notesFrom(interleave(groups.map((g) => g.pages)), groups.find((g) => g.pages.length)?.via ?? '', query);
    return found.sources.length ? save(key, found) : null;
  }
  // A browser is not told the reason when a service refuses. It is the limit when the next service does answer.
  const silent: string[] = [];
  for (const [name, ask, minutes] of services) {
    if ((rest[name] ?? 0) > Date.now()) continue;
    try {
      const result = await ask();
      for (const other of silent) rest[other] = Date.now() + 10 * 60_000;
      const found = notesFrom(result.pages, result.via, query);
      if (!found.sources.length) continue;
      return save(key, found);
    } catch (error) {
      failed(name, error, minutes, silent, signal);
    }
  }
  return null;
}
/** Null when no free service answers. An answer is remembered until the page or the server restarts, so asking again costs nothing. */
export function freeSearch(query: string, signal?: AbortSignal): Promise<Found | null> {
  return searchFree(query, signal, false);
}
/** Ask both free providers at once and keep a diverse set of pages, rather than waiting for the first one. */
export function deepSearch(query: string, signal?: AbortSignal): Promise<Found | null> {
  return searchFree(query, signal, true);
}

export interface WebLine { text: string; host: string }
/** English sentences without one of these are mostly the words under a picture. */
const VERB = /\b(?:is|are|was|were|has|have|had|can|could|will|may|might|must|do|does|did|won|began|became|happens?|happened|means?|causes?|caused|makes?|made|uses?|used|occurs?|contains?|includes?|consists?|forms?|formed|built|produces?|allows?|helps?|gives?|takes?|lives?|died)\b/i;
const START = /^(?:it|its|this|that|these|those|they|their|he|she|his|her|however|but|also|and|or|so|in this|as a result|for example|for instance|there|then|we|you|i|click|figure|photo)\b/i;
/** The best sentence of each website about a question or a topic, for when no AI model can read the pages. */
export function linesFrom(notes: string, ask: string, count = 3): WebLine[] {
  const want = wanted(ask);
  // "Who won the last one?" wants the newest year.
  const newest = /\b(?:last|latest|newest|recent|current|now|today)\b/i.test(ask) ? new Date().getFullYear() : 0;
  const fresh = (text: string) => (newest ? Math.max(0, 0.5 - (newest - Math.max(0, ...(text.match(/\b(?:19|20)\d\d\b/g) ?? []).map(Number))) * 0.06) + (/\b(?:most recent|latest|current)/i.test(text) ? 0.2 : 0) : 0);
  const best = new Map<string, WebLine & { score: number }>();
  for (const part of notes.split(/^== /m)) {
    const host = part.match(/^.* · (\S+) ==\n/)?.[1];
    if (!host) continue;
    const rows = part.slice(part.indexOf('\n') + 1).split('\n').flatMap((l) => l.split(/(?<=[.!?])\s+(?=[\p{Lu}\p{Lo}\d])/u)).map((l) => l.trim()).filter((l) => l.length >= 40 && l.length <= 240 && /[.!।]$/.test(l) && !/(?:\.{2,}|…)$/.test(l) && !START.test(l) && (!/^[\x20-\x7e]+$/.test(l) || VERB.test(l)) && !/[{}\\|=]/.test(l));
    rows.forEach((text, i) => {
      const hits = want.filter((w) => mentions(text, w) > 0).length / Math.max(1, want.length);
      const score = hits + (/\b(?:is|are|was|were) (?:an?|the)\b/i.test(text) ? 0.15 : 0) + fresh(text) - i * 0.02;
      if (hits >= 0.4 && score > (best.get(host)?.score ?? 0)) best.set(host, { text, host, score });
    });
  }
  return [...best.values()].sort((a, b) => b.score - a.score).filter((o, i, all) => all.findIndex((x) => x.text.slice(0, 40) === o.text.slice(0, 40)) === i).slice(0, count).map(({ text, host }) => ({ text: text[0].toUpperCase() + text.slice(1), host }));
}
/** The notes as an article with a heading for each page, for a topic that has no article of its own. */
export function articleFrom(notes: string, ask = ''): { text: string; credit: string } | null {
  const hostsOf = (list: string[]) => [...new Set(list)];
  if (!ask) {
    const hosts = hostsOf([...notes.matchAll(/^== .* · (\S+) ==$/gm)].map((m) => m[1]));
    if (!hosts.length) return null;
    // "Volcano | Facts and History · site.org" is "Volcano".
    return { text: notes.replace(/^== (.*) · \S+ ==$/gm, (_, title: string) => `== ${title.split(/\s[|·–—-]\s|(?<=\p{L}{4}):\s/u)[0].trim()} ==`), credit: `From ${hosts.join(', ')}.` };
  }
  const parts = notes.split(/^== /m).slice(1).flatMap((part) => {
    const at = part.indexOf('\n');
    const header = part.slice(0, at < 0 ? part.length : at).trim();
    const match = header.match(/^(.*) · (\S+) ==$/);
    if (!match?.[1] || !match[2]) return [];
    return [{ title: match[1], host: match[2], text: at < 0 ? '' : part.slice(at + 1) }];
  });
  const kept = parts.filter((p) => relevantPage(p.title, p.text, wanted(ask)));
  if (!kept.length) return null;
  const titleOf = (title: string) => title.split(/\s[|·–—-]\s|(?<=\p{L}{4}):\s/u)[0].trim();
  return {
    text: kept.map((p) => `== ${titleOf(p.title)} ==\n${p.text}`).join('\n'),
    credit: `From ${hostsOf(kept.map((p) => p.host)).join(', ')}.`,
  };
}
