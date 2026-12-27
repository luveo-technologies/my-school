/**
 * Free facts for lessons on any subject. Simple English Wikipedia first, then the full one. No key needed.
 * The student's browser asks first, because Wikipedia lets a browser ask far more often than a server. The server is the spare.
 */
import { lessonSearchText } from '@/lib/tutor/cleanup';

export interface Article {
  title: string;
  url: string;
  /** Article text with "== Heading ==" lines and a last part called "Key words". */
  text: string;
  credit: string;
  picture?: { src: string; alt: string };
}
type Json = Record<string, unknown>;
interface Page { title: string; missing?: boolean; known?: boolean; extract?: string; fullurl?: string; pageimage?: string; description?: string; pageprops?: Json; imageinfo?: { thumburl?: string; extmetadata?: Record<string, { value: string }> }[] }

const BROWSER = typeof window !== 'undefined';
/** Wikipedia asks servers to say who runs them. The address of the site, or a contact the owner sets, is used. */
const headers = (): Record<string, string> => {
  if (BROWSER) return {};
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const contact = process.env.MY_SCHOOL_CONTACT || (site ? `https://${site}` : '');
  return { 'user-agent': `MySchool/1.0 (${contact ? `${contact}; ` : ''}school classroom app)` };
};
const pause = (s: number) => new Promise((done) => setTimeout(done, s * 1000));
const kept = new Map<string, Promise<Json>>();
async function ask(url: string): Promise<Json> {
  let r = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(8000) });
  const later = Number(r.headers.get('retry-after') ?? 10);
  if (r.status === 429 && later <= 25) {
    await pause(later + 1);
    r = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(8000) });
  }
  if (!r.ok) throw new Error(`Wikipedia answered with error ${r.status}.`);
  return (await r.json()) as Json;
}
/** Answers are remembered until the page or the server restarts, so the same topic is asked for once. */
function api(host: string, params: Record<string, string>): Promise<Json> {
  const url = `https://${host}.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...(BROWSER ? { origin: '*' } : {}), ...params })}`;
  const got = kept.get(url) ?? ask(url);
  kept.set(url, got);
  got.catch(() => kept.delete(url));
  if (kept.size > 120) kept.delete(kept.keys().next().value!);
  return got;
}
const pagesOf = (j: Json) => ((j.query as { pages?: Page[] } | undefined)?.pages ?? []).filter((p) => !p.missing || p.known);
const stems = (s: string) => (s.toLowerCase().match(/[\p{L}\p{M}\d]{2,}/gu) ?? []).filter((w) => !/^(the|and|of|in|on|to|for|an|by|is|are)$/.test(w)).map((w) => w.replace(/(ies|es|s|ing|ed)$/, ''));

/** "Explain how volcanoes erupt to a grade 9 class" becomes "volcanoes erupt". */
export function searchWords(text: string): string {
  // "Grammar: adjectives" is about adjectives.
  let q = lessonSearchText(text).replace(/\s+/g, ' ').replace(/^[\p{L} ]{3,20}: (?=\S{3})/u, '').replace(/\b(for|to)? ?(a |an |my )?(grade|year|class) \d+( (class|student|students|pupils))?\b/gi, ' ').replace(/[?!.“”"]/g, ' ')
    // "Photosynthesis in 10 mins with a quiz" is about photosynthesis. The other words led the search to a wrong article.
    .replace(/\b(?:(?:in|within|for|only|just|about) )*(?:\d+|an?|one|two|five|ten|fifteen|twenty|thirty) ?-?(?:min(?:ute)?s?|mins?|m|hrs?|hours?)\.?\b/gi, ' ')
    .replace(/\b(?:with|and) (?:an? |some |lots of )?(?:quiz(?:zes)?|games?|simulations?|projects?|pictures?|examples?)\b/gi, ' ').replace(/\b(?:for beginners|step by step|in (?:simple|easy) (?:words|english)|please|quickly)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  for (let last = ''; last !== q; ) {
    last = q;
    q = q.replace(/^(please|can you|could you|i want to (learn|know)|help me (with|learn|understand)?|teach me|tell me|explain|describe|make( me)?|give me|a? ?(lesson|course|class|quiz) (on|about)|about|what (is|are|was|were)|who (is|was|were)|why (is|are|do|does|did|was|were)|how (do|does|did|is|are|was|were|to)|how|the|a|an)\s+/i, '').trim();
  }
  return q.slice(0, 120);
}
async function search(host: string, q: string): Promise<string[]> {
  const j = await api(host, { list: 'search', srsearch: q, srlimit: '6', srnamespace: '0' });
  const want = new Set(stems(q));
  const hits = (j.query as { search?: { title: string }[] } | undefined)?.search ?? [];
  const ranked = hits.map(({ title }, rank) => {
    const words = stems(title);
    const same = words.filter((w) => want.has(w)).length;
    return { title, same, score: same / Math.max(1, words.length) + same / Math.max(1, want.size) + (same === words.length ? 0.25 : 0) - rank * 0.06 };
  }).filter((h) => !/^list of|disambiguation|\((song|album|film|band|tv series|video game|novel)\)/i.test(h.title));
  // Keep the old fallback only when no result shares a topic word. Otherwise an
  // English result about an unrelated subject can win merely because it ranks high.
  const relevant = ranked.filter((h) => h.same > 0);
  return (relevant.length ? relevant : ranked).sort((a, b) => b.score - a.score).map((h) => h.title);
}
async function read(host: string, title: string, intro: boolean): Promise<Page | null> {
  const [page] = pagesOf(await api(host, { prop: 'extracts|info|pageprops|pageimages', explaintext: '1', ...(intro ? { exintro: '1' } : {}), inprop: 'url', redirects: '1', piprop: 'name', pilicense: 'free', titles: title }));
  return page?.extract && !('disambiguation' in (page.pageprops ?? {})) ? page : null;
}
/** A film or a song with the same name as a school topic is not the topic. */
const SHOW = /\b(?:is|was) (?:an?|the) (?:[\w’'-]+ ){0,7}(?:film|movie|album|song|single|band|sitcom|television series|video game)\b/i;
async function find(query: string, intro = false, raw = false): Promise<{ host: string; page: Page } | null> {
  // A model-written search is used as written; keyword cleanup is only for the built-in lookup.
  const q = raw ? query.replace(/\s+/g, ' ').trim() : searchWords(query);
  if (q.length < 2) return null;
  const wanted = new Set(stems(q));
  let spare: { host: string; page: Page } | null = null;
  for (const host of ['simple', 'en']) {
    for (const title of (await search(host, q)).slice(0, 3)) {
      const page = await read(host, title, intro);
      if (!page || (SHOW.test(page.extract!.slice(0, 300)) && !/\b(film|movie|song|album|band|show|series|game)s?\b/i.test(q))) continue;
      const pageWords = new Set(stems(`${page.title} ${page.extract}`));
      if (wanted.size && ![...wanted].some((w) => pageWords.has(w))) continue;
      if (intro || page.extract!.length > 1800 || host === 'en') return { host, page };
      spare ??= { host, page };
    }
  }
  return spare;
}
/** Short meanings for the words the first paragraph links to. */
async function keyWords(host: string, page: Page): Promise<string> {
  const j = await api(host, { action: 'parse', page: page.title, prop: 'links', section: '0', redirects: '1' });
  const text = page.extract!.toLowerCase();
  const links = ((j.parse as { links?: { ns: number; exists?: boolean; title: string }[] } | undefined)?.links ?? []).filter((l) => l.ns === 0 && l.title !== page.title && l.title.length < 32 && !/\d|\(/.test(l.title) && text.includes(l.title.toLowerCase())).map((l) => l.title);
  if (!links.length) return '';
  const count = (t: string) => text.split(t.toLowerCase()).length;
  const titles = links.sort((a, b) => count(b) - count(a)).slice(0, 20);
  const rows = pagesOf(await api('en', { prop: 'description', titles: titles.join('|'), redirects: '1' }));
  return rows.filter((r) => r.description && r.description.length > 14 && r.description.length < 110 && !/wikimedia|disambiguation|topics referred|\b(film|album|song|single|video game)\b/i.test(r.description)).sort((a, b) => count(b.title) - count(a.title)).slice(0, 8).map((r) => `${r.title}: ${r.description}`).join('\n');
}
const plain = (html = '') => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&[a-z]+;|&#\d+;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
/** The article's main picture, small enough to keep on the device, with the name of its maker. */
async function pictureOf(host: string, page: Page): Promise<{ src: string; alt: string; credit: string } | null> {
  if (!page.pageimage) return null;
  const [file] = pagesOf(await api(host, { prop: 'imageinfo', titles: `File:${page.pageimage}`, iiprop: 'url|extmetadata', iiurlwidth: '640' }));
  const info = file?.imageinfo?.[0];
  const licence = plain(info?.extmetadata?.LicenseShortName?.value);
  if (!info?.thumburl || !licence || new URL(info.thumburl).hostname !== 'upload.wikimedia.org') return null;
  const r = await fetch(info.thumburl, { headers: headers(), signal: AbortSignal.timeout(8000) });
  const mime = r.headers.get('content-type')?.split(';')[0] ?? '';
  if (!r.ok || !/^image\/(png|jpeg|webp)$/.test(mime)) return null;
  const data = new Uint8Array(await r.arrayBuffer());
  if (data.length > 450_000) return null;
  let bytes = '';
  for (let i = 0; i < data.length; i += 8192) bytes += String.fromCharCode(...data.subarray(i, i + 8192));
  return { src: `data:${mime};base64,${btoa(bytes)}`, alt: page.title, credit: `Picture: ${plain(info.extmetadata?.Artist?.value) || 'Wikimedia Commons'}, ${licence}.` };
}
export async function findArticle(query: string, options: { raw?: boolean } = {}): Promise<Article | null> {
  const got = await find(query, false, !!options.raw);
  if (!got) return null;
  const { host, page } = got;
  const [words, picture] = await Promise.all([keyWords(host, page).catch(() => ''), pictureOf(host, page).catch(() => null)]);
  const url = page.fullurl ?? `https://${host}.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`;
  return {
    title: page.title, url,
    text: `${page.extract!.slice(0, 20_000)}${words ? `\n== Key words ==\n${words}` : ''}`,
    credit: `Shortened from “${page.title}”, ${decodeURI(url).replace('https://', '')} (CC BY-SA 4.0).${picture ? ` ${picture.credit}` : ''}`,
    ...(picture ? { picture: { src: picture.src, alt: picture.alt } } : {}),
  };
}
/** Two or three sentences that answer "what is …". */
export async function quickFact(query: string): Promise<{ title: string; text: string } | null> {
  const got = await find(query, true);
  if (!got) return null;
  return { title: got.page.title, text: got.page.extract! };
}
