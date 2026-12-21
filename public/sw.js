/* My School works without the internet: pages, your lessons, practice and Formula Pocket are kept on the device. */
const VERSION = `my-school-${new URL(location.href).searchParams.get('v')}`;
const PAGES = ['/', '/fix-my-maths', '/formula-pocket', '/workspace', '/pbl-v3', '/daily', '/voice-worker.js', '/settings', '/generation-preview', '/classroom/offline', '/making/offline', '/project-workspace/offline', '/paper/offline', '/manifest.webmanifest', '/icon.svg', '/icon-192.png'];
/* Pages for one lesson or project are the same page with a different id in the address. */
const SHELLS = [['/making/', '/making/offline'], ['/classroom/', '/classroom/offline'], ['/project-workspace/', '/project-workspace/offline'], ['/paper/', '/paper/offline']];

async function fill() {
  const cache = await caches.open(VERSION);
  await Promise.all(PAGES.map((p) => cache.add(new Request(p, { cache: 'reload' })).catch(() => {})));
  const { files } = await fetch('/offline-files').then((r) => r.json()).catch(() => ({ files: [] }));
  const queue = [...files];
  const work = async () => {
    for (let f = queue.shift(); f; f = queue.shift()) if (!(await cache.match(f))) await cache.add(f).catch(() => {});
  };
  await Promise.all(Array.from({ length: 6 }, work));
}
self.addEventListener('install', (e) => { e.waitUntil(fill().then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('my-school-') && key !== VERSION) await caches.delete(key);
    await self.clients.claim();
  })());
});
async function page(request) {
  const { pathname } = new URL(request.url);
  const cache = await caches.open(VERSION);
  const stored = async () => (await cache.match(pathname)) ?? (await cache.match(SHELLS.find(([from]) => pathname.startsWith(from))?.[1] ?? '/')) ?? Response.error();
  const live = fetch(request).then((r) => {
    if (r.ok && !SHELLS.some(([from]) => pathname.startsWith(from))) void cache.put(pathname, r.clone());
    return r;
  });
  // On a very slow connection the stored page is shown after four seconds.
  const slow = new Promise((ok) => { setTimeout(async () => { const r = await stored(); if (r.type !== 'error') ok(r); }, 4000); });
  return Promise.race([live.catch(stored), slow]);
}
async function asset(request) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  const r = await fetch(request);
  if (r.ok) void cache.put(request, r.clone());
  return r;
}
self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') e.respondWith(page(request));
  else if (url.pathname.startsWith('/_next/static/') || /\.(svg|png|webmanifest)$|^\/voice-worker\.js$/.test(url.pathname)) e.respondWith(asset(request));
});
