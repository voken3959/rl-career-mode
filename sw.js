/* Road To Pro — service worker
 * Shell pages, shared CSS, fonts and core scripts are precached so the site
 * opens with no connection. Big data files (tournaments, pro list, bot files,
 * .glb) are left to the browser cache or the runtime cache on first use,
 * never the install step.
 * Bump VERSION when the shell list or cache rules change.
 */
const VERSION = 'rtp-2026-12-17-04';
const SHELL_CACHE = 'rtp-shell-' + VERSION;
const RUNTIME_CACHE = 'rtp-runtime-' + VERSION;
const RUNTIME_LIMIT = 220;

/* Public pages. Each URL is fetched at install and kept as the offline copy. */
const PAGES = [
  '/',
  '/tournaments',
  '/tournament',
  '/rankings',
  '/stats',
  '/season',
  '/database',
  '/team',
  '/following',
  '/simulator',
  '/score-reader',
  '/pickems',
  '/predict',
  '/terms',
  '/match3d',
  '/ocr'
];

/* Exact URLs the pages request, including their ?v= version. The HTML asks
 * for these strings character for character, so the cache keys must match:
 * an offline request for /x.js?v=9 must find /x.js?v=9, not /x.js.
 * A few files are used with two versions on different pages (for example
 * skin.css?v=6 on match3d.html and skin.css?v=19 elsewhere); both keys point
 * at the same file. Keep this list in step with the pages (tools/README.md). */
const STYLES = [
  '/hub.bundle.css?v=347b3ee8a2',
  '/styles.css?v=9',
  '/skin.css?v=19',
  '/skin.css?v=6',
  '/career.css?v=18',
  '/ui.css?v=6',
  '/anim.css?v=1',
  '/clean.css?v=8',
  '/live.css?v=6',
  '/comfy.css?v=1',
  '/shell.css?v=2',
  '/database.css?v=5',
  '/database.css?v=6',
  '/tournaments.css?v=30',
  '/follow.css?v=1',
  '/follow.css?v=2',
  '/rankings.css?v=2',
  '/stats.css?v=2',
  '/season.css?v=3',
  '/simulator.css?v=2',
  '/score-reader/score-reader.css?v=5',
  '/ocr/ocr.css?v=2',
  '/pickems/pickems.css?v=1',
  '/predict/predict.css?v=2',
  '/terms/terms.css?v=1',
  '/team/team.css?v=8',
  '/tournament/event.css?v=2',
  '/match3d.css?v=21',
  '/motion.css?v=6',
  '/i18n.css?v=1',
  '/assets/flags.css?v=2'
];

const SCRIPTS = [
  '/hub.js?v=3',
  '/assets/hero-contour.js?v=3',
  '/startgg.js?v=1',
  '/assets/startgg.js?v=1',
  '/assets/team-logos.js?v=6',
  '/teams.js?v=19',
  '/assets/rlcs-history.js?v=1',
  '/assets/event-extras.js?v=1',
  '/placement.js?v=5',
  '/tournaments.js?v=57',
  '/tournament/event-boot.js?v=3',
  '/ocr-live.js?v=8',
  '/follow.js?v=1',
  '/follow.js?v=2',
  '/assets/team-elo.js?v=2',
  '/rankings.js?v=2',
  '/assets/rlcs-leaderboard.js?v=1',
  '/season.js?v=3',
  '/database.js?v=9',
  '/pro-nats.js?v=3',
  '/team/team-data.js?v=4',
  '/team/team.js?v=10',
  '/following/following.js?v=2',
  '/simulator.js?v=2',
  '/stats.js?v=2',
  '/match3d.js?v=73',
  '/local-update.js',
  '/shell.js?v=7',
  '/assets/pwa.js',
  '/score-reader/score-reader.js?v=24',
  '/pickems/pickems.js?v=1',
  '/predict/predict.js?v=4',
  '/ocr/ocr.js?v=9',
  '/ocr/team-tags.js?v=3',
  '/motion.js?v=4',
  '/i18n.js?v=1',
  '/assets/flags.js?v=2'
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

/* Big data files stay out of the install step. They are cached on first use
 * by the runtime cache, and the browser cache holds the bot files. */
const NEVER_CACHE = /\.(glb|bin)$/i;
const PASSTHROUGH_JSON = /\/(ocr-live\.json|ownbot\.json)$/i;
/* Data files that the scheduled workflows rewrite in place (the HTML keeps
 * the same ?v=). They get a quiet background refresh so the next visit has
 * the new numbers, while an offline visit still gets the saved copy. */
const DATA_ASSET = /^\/assets\/(tournaments|pro-players|rlcs-history|rlcs-leaderboard|team-elo|event-extras|pro-mmr|team-logos|startgg)\.(js|json)$/i;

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
    /* First install: there is no old worker to replace, so take over at once.
       An update waits until the user clicks Reload in the pwa.js toast; that
       sends SKIP_WAITING. */
    if (!self.registration.active) await self.skipWaiting();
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

/* Cache keys for pages: '/tournaments' is stored as '/tournaments'. A visitor
 * may still land on '/tournaments/' or '/match3d.html' (plain static hosts),
 * so try the small set of equivalent paths before giving up. */
function pageKeys(pathname) {
  const keys = [pathname];
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean !== '/') {
    keys.push(clean, clean + '/', clean + '/index.html');
    if (/\.html$/i.test(clean)) keys.push(clean.replace(/\.html$/i, ''));
    else keys.push(clean + '.html');
  }
  return keys.filter((value, index) => value && keys.indexOf(value) === index);
}

async function matchPage(shell, pathname) {
  const keys = pageKeys(pathname);
  for (const key of keys) {
    const hit = await shell.match(key, { ignoreSearch: true });
    if (hit) return hit;
  }
  return null;
}

/* Pages are precached at install and refreshed in the background. A link
 * change opens at once from the cache while the network copy updates. */
async function handleNavigation(request) {
  const shell = await caches.open(SHELL_CACHE);
  const url = new URL(request.url);
  const key = url.pathname.replace(/\/index\.html$/i, '/').replace(/\.html$/i, '').replace(/\/+$/, '') || '/';
  const cached = await matchPage(shell, url.pathname);
  const network = fetch(request).then(async (res) => {
    if (cacheable(res)) {
      try { await shell.put(key, res.clone()); } catch (err) { /* cache is full or blocked */ }
    }
    return res;
  }).catch(() => null);
  if (cached) {
    network.catch(() => {});
    return cached;
  }
  const res = await network;
  if (res) return res;
  return new Response(OFFLINE_HTML, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

/* JSON under /assets/ (tournaments.json, pro-mmr.json) changes with each data
 * update and carries no ?v=, so try the network first and fall back to cache. */
async function handleJson(request, shell, runtime) {
  try {
    const res = await fetch(request);
    if (cacheable(res)) {
      runtime.put(request, res.clone()).then(() => trimRuntime(runtime)).catch(() => {});
    }
    return res;
  } catch (err) {
    const cached = (await shell.match(request)) || (await runtime.match(request));
    if (cached) return cached;
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

async function handleAsset(request) {
  const url = new URL(request.url);
  const path = url.pathname;

  /* Bot models and policies are large and come from the browser cache. */
  if (NEVER_CACHE.test(path) || PASSTHROUGH_JSON.test(path)) return fetch(request);

  /* Predictor config changes after setup. Never serve an old cached copy. */
  if (path === '/assets/predict-config.js') return fetch(request);

  const shell = await caches.open(SHELL_CACHE);
  const runtime = await caches.open(RUNTIME_CACHE);

  if (path.startsWith('/assets/') && path.endsWith('.json')) {
    return handleJson(request, shell, runtime);
  }

  /* Exact match, not ignoreSearch: a request for ?v=9 must never be answered
     with ?v=8. Precache entries live in SHELL_CACHE, runtime data in
     RUNTIME_CACHE; both count as a hit. */
  const shellHit = await shell.match(request);
  const runtimeHit = shellHit ? null : await runtime.match(request);
  const cached = shellHit || runtimeHit;
  if (cached) {
    /* Refresh in the background when the file is rewritten by a data job, or
       when it came from the runtime cache without a ?v= version. */
    const refresh = DATA_ASSET.test(path) || (!shellHit && !url.searchParams.has('v'));
    if (refresh) {
      const target = shellHit ? shell : runtime;
      fetch(request).then((res) => {
        if (!cacheable(res)) return null;
        return target.put(request, res.clone()).then(() => (target === runtime ? trimRuntime(runtime) : null));
      }).catch(() => {});
    }
    return cached;
  }

  try {
    const res = await fetch(request);
    if (cacheable(res)) {
      runtime.put(request, res.clone()).then(() => trimRuntime(runtime)).catch(() => {});
    }
    return res;
  } catch (err) {
    return new Response('', { status: 504, statusText: 'Offline' });
  }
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

  event.respondWith(handleAsset(request));
});
