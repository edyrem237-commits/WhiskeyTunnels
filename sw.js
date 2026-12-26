// Playing without internet: keeps a full copy of the game on the device (js/60-touch.js registers this on the live site).
// The deploy stamps the build id here and writes offline.json, the list of files to keep (tools/offline-files.js).
//
// - A new deploy changes this file, so the browser fetches the whole new copy next to the old one. The old copy goes
//   away once the new one is complete and no page uses it, so a dropped connection never leaves half a game.
// - Pages are asked for online first, so updates arrive at once; without an answer in a few seconds the copy is used.
// - Everything else has the build id in its address and never changes: the copy first, then the network.
const BUILD = '__BUILD__';
// the two editions share one browser storage, so each only tidies its own copies
const EDITION = '__EDITION__';
const COPIES = EDITION === 'home' ? 'wt-home-' : 'wt-game-';
const CACHE = COPIES + BUILD;
const PATIENCE = 4000; // ms to wait for the page online when there is a copy

self.addEventListener('install', e => {
  const keep = async () => {
    const files = await (await fetch('offline.json?v=' + BUILD, { cache: 'no-store' })).json(),
      cache = await caches.open(CACHE),
      todo = files.map(f => (/\.(html|png|webmanifest)$/.test(f) ? f : f + '?v=' + BUILD));
    const worker = async () => {
      for (let f = todo.pop(); f; f = todo.pop()) {
        if (await cache.match(f)) continue; // an install that was cut off goes on where it stopped
        const r = await fetch(f, f.includes('?') ? {} : { cache: 'no-cache' });
        if (!r.ok) throw new Error(f + ': HTTP ' + r.status);
        await cache.put(f, r);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
  };
  /** @type {any} */ (e).waitUntil(keep());
});
self.addEventListener('activate', e => {
  const tidy = async () => {
    for (const name of await caches.keys()) if (name.startsWith(COPIES) && name !== CACHE) await caches.delete(name);
    await /** @type {any} */ (self).clients.claim();
  };
  /** @type {any} */ (e).waitUntil(tidy());
});

const home = new URL('./', self.location.href).href;
async function page(request) {
  const url = new URL(request.url);
  url.search = '';
  const cache = await caches.open(CACHE),
    copy = await cache.match(url.href === home ? 'index.html' : url.href);
  if (!copy) return fetch(request);
  return Promise.race([
    fetch(request).then(
      r => (r.ok ? r : copy.clone()),
      () => copy.clone()
    ),
    new Promise(ok => setTimeout(() => ok(copy.clone()), PATIENCE)),
  ]);
}
async function file(request) {
  const cache = await caches.open(CACHE),
    copy = await cache.match(request.url);
  if (!copy) return fetch(request);
  // iPhones ask for sound in pieces and refuse a whole file
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || '');
  if (!range) return copy;
  const all = await copy.blob(),
    from = +range[1],
    to = Math.min(range[2] ? +range[2] : all.size - 1, all.size - 1);
  return new Response(all.slice(from, to + 1), {
    status: 206,
    headers: {
      'Content-Type': copy.headers.get('Content-Type') || '',
      'Content-Range': 'bytes ' + from + '-' + to + '/' + all.size,
      'Content-Length': String(to + 1 - from),
    },
  });
}
self.addEventListener('fetch', e => {
  const event = /** @type {any} */ (e),
    request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(home)) return;
  event.respondWith(request.mode === 'navigate' ? page(request) : file(request));
});
