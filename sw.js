/* Road To Pro — service worker
 * Shell pages, shared CSS, fonts and core scripts are precached so the site
 * opens with no connection. Big data files (tournaments, pro list, .glb) are
 * left to the browser cache on first use, never the install step.
 * Bump VERSION when the shell list or cache rules change.
 */
const VERSION = 'rtp-2026-12-16-1';
const SHELL_CACHE = 'rtp-shell-' + VERSION;
const RUNTIME_CACHE = 'rtp-runtime-' + VERSION;
const RUNTIME_LIMIT = 220;

const PAGES = [
  '/',
  '/achievements',
  '/career',
  '/clubs',
  '/database',
  '/friends',
  '/garage',
  '/leaderboard',
  '/matches',
  '/player',
  '/score-reader',
  '/ocr',
  '/settings',
  '/team',
  '/tournament',
  '/tournaments',
  '/training',
  '/following',
  '/rankings',
  '/season',
  '/simulator',
  '/stats'
];

const STYLES = [
  '/styles.css',
  '/skin.css',
  '/career.css',
  '/ui.css',
  '/anim.css',
  '/clean.css',
  '/live.css',
  '/comfy.css',
  '/hub.css',
  '/database.css',
  '/shell.css',
  '/profile.css',
  '/tournaments.css',
  '/team/team.css',
  '/tournament/event.css',
  '/score-reader/score-reader.css',
  '/ocr/ocr.css',
  '/follow.css',
  '/rankings.css',
  '/season.css',
  '/simulator.css',
  '/stats.css',
  '/motion.css'
];

const SCRIPTS = [
  '/assets/team-logos.js',
  '/teams.js',
  '/pro-nats.js',
  '/local-update.js',
  '/game.js',
  '/career-core.js',
  '/career-ui.js',
  '/play2d.js',
  '/manager.js',
  '/database.js',
  '/tournaments.js',
  '/placement.js',
  '/team/team.js',
  '/team/team-data.js',
  '/score-reader/score-reader.js',
  '/ocr/ocr.js',
  '/ocr/team-tags.js',
  '/ocr-live.js',
  '/shell.js',
  '/assets/pwa.js',
  '/follow.js',
  '/rankings.js',
  '/season.js',
  '/simulator.js',
  '/stats.js',
  '/following/following.js',
  '/assets/rlcs-leaderboard.js',
  '/assets/team-elo.js',
  '/assets/event-extras.js',
  '/motion.js'
];

const FONTS = [
  '/assets/fonts/geist.woff2',
  '/assets/fonts/barlow-cond-600.woff2',
  '/assets/fonts/barlow-cond-800i.woff2'
];

const IMAGES = [
  '/assets/favicon.svg',
  '/assets/road-to-pro-640.webp',
  '/assets/rl-default.png',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/assets/icons/icon-maskable-512.png'
];

const PRECACHE = PAGES.concat(STYLES, SCRIPTS, FONTS, IMAGES);

const OFFLINE_HTML =
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<title>Offline — Road To Pro</title></head>' +
  '<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0d1016;color:#e8ebf0;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px">' +
  '<div><h1 style="margin:0 0 8px;font-size:24px">You are offline</h1>' +
  '<p style="margin:0 0 20px;color:#8b94a4">This page is not saved on this device yet. Open it once online and it stays available.</p>' +
  '<a href="/" style="display:inline-block;padding:10px 16px;border-radius:10px;background:#ffd23f;color:#0d1016;font-weight:700;text-decoration:none">Back to the home page</a></div>' +
  '</body></html>';

async function precacheOne(cache, url) {
  try {
    const res = await fetch(new Request(url, { cache: 'reload', credentials: 'same-origin' }));
    if (res && res.ok) await cache.put(url, res);
  } catch (err) {
    /* one missing file must not fail the whole install */
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await Promise.all(PRECACHE.map((url) => precacheOne(cache, url)));
    /* Take over at once: otherwise the previous worker can keep answering a
       refresh with the older script and style versions. */
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => {
      if (key !== SHELL_CACHE && key !== RUNTIME_CACHE) return caches.delete(key);
      return null;
    }));
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.disable(); } catch (err) { /* older browsers */ }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data.type === 'CLEAR_RUNTIME') caches.delete(RUNTIME_CACHE);
});

async function trimRuntime(cache) {
  const keys = await cache.keys();
  if (keys.length <= RUNTIME_LIMIT) return;
  const extra = keys.slice(0, keys.length - RUNTIME_LIMIT);
  await Promise.all(extra.map((req) => cache.delete(req)));
}

function cacheable(res) {
  return !!(res && res.ok && res.status === 200 && (res.type === 'basic' || res.type === 'default'));
}

async function handleNavigation(request) {
  const shell = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(request);
    if (cacheable(res)) {
      const url = new URL(request.url);
      if (!url.search) shell.put(url.pathname, res.clone()).catch(() => {});
    }
    return res;
  } catch (err) {
    const cached = await shell.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const root = await shell.match('/');
    if (root) return root;
    return new Response(OFFLINE_HTML, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  }
}

async function handleAsset(request) {
  const url = new URL(request.url);
  /* the 3D model is 12 MB: let the normal HTTP cache deal with it */
  if (/\.glb$/i.test(url.pathname)) return fetch(request);
  /* the OCR feed changes about every second: never serve a cached copy */
  if (/\/ocr-live\.json$/i.test(url.pathname)) return fetch(request);

  const cache = await caches.open(RUNTIME_CACHE);
  /* Exact match, not ignoreSearch: script and style URLs carry ?v=, so an
     old cached copy must not answer a request for a newer version. */
  const cached = await cache.match(request);
  const network = fetch(request).then((res) => {
    if (cacheable(res)) {
      cache.put(request, res.clone()).then(() => trimRuntime(cache)).catch(() => {});
    }
    return res;
  }).catch(() => null);

  if (cached) {
    network.catch(() => {});
    return cached;
  }
  const res = await network;
  if (res) return res;
  return new Response('', { status: 504, statusText: 'Offline' });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try { url = new URL(request.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js') return;

  /* Images: let the browser's own HTTP cache serve them. Returning them from
     CacheStorage makes the renderer decode every badge again on each load,
     which shows as a flash of blank badges on a refresh. */
  if (request.destination === 'image') return;

  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(handleNavigation(request));
    return;
  }

  if (url.pathname.startsWith('/assets/pro-players.js') || url.pathname.startsWith('/assets/tournaments.js')) {
    /* big data files: cache after they arrive, but never on the install path */
    event.respondWith(handleAsset(request));
    return;
  }

  event.respondWith(handleAsset(request));
});
