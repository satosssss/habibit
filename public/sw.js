/* Habibit service worker — offline foundation.
 *
 * What it does, and (just as important) what it refuses to do:
 *
 *  - Pages (navigations): network-first with a short timeout, falling back to
 *    the cached copy of THAT route, then to /offline.html. Only a clean,
 *    non-redirected 200 HTML page is ever stored, and never /login, so a
 *    signed-out visit can never poison the cache. Nothing behind auth is
 *    precached at install; pages are stored as the signed-in user visits them
 *    or when the app asks for them with a `warm-pages` message.
 *  - Static assets (/_next/static/*, /icons/*): cache-first. Their file names
 *    are content-hashed, so a cached copy is never stale.
 *  - Everything else is left to the browser: /api/* (auth cookies and AI
 *    replies must never be replayed from disk), cross-origin requests, non-GET
 *    requests, and Next's own client-navigation data requests. When one of
 *    those fails offline, Next falls back to a full page load, which lands in
 *    the navigation path above.
 *
 * Cache names are stable (not versioned) so a deploy never drops the pages a
 * user can open offline; hashed assets from older builds stay available until
 * the size caps evict them. VERSION exists only to make a changed worker byte-
 * different and to tag this generation in DevTools.
 */
const VERSION = 'habibit-v2';
const SHELL_CACHE = 'habibit-shell';     // /offline.html
const PAGE_CACHE = 'habibit-pages';      // visited / warmed app pages
const STATIC_CACHE = 'habibit-static';   // hashed assets and icons
const KNOWN_CACHES = [SHELL_CACHE, PAGE_CACHE, STATIC_CACHE];

const OFFLINE_URL = '/offline.html';
const PRECACHE_STATIC = ['/icons/icon-192.png', '/icons/icon-512.png'];
const STATIC_PREFIXES = ['/_next/static/', '/icons/'];
const NEVER_STORE_PAGES = ['/login'];

const NAV_TIMEOUT_MS = 3000;
const MAX_PAGES = 60;
const MAX_STATIC = 300;
const MAX_WARM_PATHS = 30;
const MAX_WARM_ASSETS = 150;
const WARM_ASSET_BATCH = 6;

/**
 * Hashed build assets named inside a page: <script src>, <link href> and the
 * flight payload's escaped chunk lists ("static/chunks/…", no /_next/ prefix).
 * Group 1 = the preceding character, group 2 = the path.
 */
const ASSET_PATTERN = /(^|[^A-Za-z0-9_.\-/])((?:\/_next\/)?static\/(?:chunks|css|media)\/[A-Za-z0-9_\-./%@~[\]()]+?\.(?:js|css|woff2?))/g;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // The offline page is required: if it cannot be stored, the install fails
    // and the browser keeps the previous worker rather than a half-working one.
    const shell = await caches.open(SHELL_CACHE);
    await shell.add(OFFLINE_URL);
    const statics = await caches.open(STATIC_CACHE);
    await Promise.all(PRECACHE_STATIC.map((url) => statics.add(url).catch(() => undefined)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Drops the v1 caches (habibit-v1-shell / habibit-v1-runtime) and any other
    // habibit-* cache this worker does not own.
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => name.startsWith('habibit-') && !KNOWN_CACHES.includes(name))
        .map((name) => caches.delete(name)),
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (isFrameworkDataRequest(request, url)) return;
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(event));
    return;
  }
  if (isStaticAsset(url)) {
    event.respondWith(handleStatic(event));
  }
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'warm-pages') event.waitUntil(warmPages(data.paths));
});

function isFrameworkDataRequest(request, url) {
  return request.headers.get('RSC') !== null || url.searchParams.has('_rsc');
}

function isStaticAsset(url) {
  return STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

/** A page worth keeping: clean 200, same-origin, not redirected, HTML, not /login. */
function isStorablePage(response, pathname) {
  if (response.status !== 200 || response.type !== 'basic' || response.redirected) return false;
  if (NEVER_STORE_PAGES.includes(pathname)) return false;
  const type = response.headers.get('content-type') || '';
  return type.includes('text/html');
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => { clearTimeout(id); resolve(value); },
      (error) => { clearTimeout(id); reject(error); },
    );
  });
}

/** Evicts the oldest entries beyond `max` (Cache#keys is in insertion order). */
async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  const extra = keys.length - max;
  for (let i = 0; i < extra; i += 1) await cache.delete(keys[i]);
}

async function storePage(url, response) {
  const cache = await caches.open(PAGE_CACHE);
  await cache.put(url, response);
  await trim(PAGE_CACHE, MAX_PAGES);
}

async function offlineFallback() {
  const shell = await caches.open(SHELL_CACHE);
  return (await shell.match(OFFLINE_URL)) || Response.error();
}

async function handleNavigation(event) {
  const { request } = event;
  const pathname = new URL(request.url).pathname;
  const pages = await caches.open(PAGE_CACHE);
  const cached = await pages.match(request.url);

  const network = fetch(request).then((response) => {
    if (isStorablePage(response, pathname)) {
      // Clone before the page consumes the body; storing outlives the response.
      event.waitUntil(storePage(request.url, response.clone()).catch(() => undefined));
    }
    return response;
  });

  if (!cached) {
    try {
      return await network;
    } catch {
      return offlineFallback();
    }
  }
  try {
    const response = await withTimeout(network, NAV_TIMEOUT_MS);
    // A server error should not replace a page the user could still open.
    return response.status >= 500 ? cached : response;
  } catch {
    return cached;
  }
}

function isStorableAsset(response) {
  return response.status === 200 && (response.type === 'basic' || response.type === 'cors');
}

async function storeAsset(url, response) {
  const cache = await caches.open(STATIC_CACHE);
  await cache.put(url, response);
  await trim(STATIC_CACHE, MAX_STATIC);
}

async function handleStatic(event) {
  const { request } = event;
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request.url);
  if (hit) return hit;
  try {
    const response = await fetch(request);
    if (isStorableAsset(response)) {
      event.waitUntil(storeAsset(request.url, response.clone()).catch(() => undefined));
    }
    return response;
  } catch {
    return Response.error();
  }
}

/** Same-origin hashed asset URLs referenced by a page's HTML, de-duplicated. */
function assetUrlsIn(html) {
  const found = new Set();
  for (const match of html.matchAll(ASSET_PATTERN)) {
    // Group 1 is the character before the path: it rules out another host's
    // ".com/_next/static/…" and "…/static/…" fragments without a lookbehind
    // (unsupported before Safari 16.4, which would break the whole worker).
    const path = match[2].startsWith('/_next/') ? match[2] : `/_next/${match[2]}`;
    found.add(new URL(path, self.location.origin).href);
  }
  return found;
}

/**
 * A stored page is useless offline if the scripts it loads were never
 * downloaded (routes nothing links to are never prefetched), so warming a page
 * also fetches its assets. Bounded, batched, and failures are skipped.
 */
async function warmAssets(urls) {
  const cache = await caches.open(STATIC_CACHE);
  const wanted = [...urls].slice(0, MAX_WARM_ASSETS);
  for (let i = 0; i < wanted.length; i += WARM_ASSET_BATCH) {
    await Promise.all(wanted.slice(i, i + WARM_ASSET_BATCH).map(async (url) => {
      try {
        if (await cache.match(url)) return;
        const response = await fetch(url);
        if (isStorableAsset(response)) await storeAsset(url, response);
      } catch { /* skip: the browser will fetch it online on first use */ }
    }));
  }
}

/** Fetches and stores same-origin app pages on request from the signed-in app. */
async function warmPages(paths) {
  if (!Array.isArray(paths)) return;
  const targets = [];
  for (const path of paths) {
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) continue;
    let url;
    try { url = new URL(path, self.location.origin); } catch { continue; }
    // `/\host` and similar parse to another origin; trust only the parsed result.
    if (url.origin !== self.location.origin) continue;
    if (url.pathname.startsWith('/api/') || NEVER_STORE_PAGES.includes(url.pathname)) continue;
    targets.push(url);
    if (targets.length >= MAX_WARM_PATHS) break;
  }
  const assets = new Set();
  await Promise.all(targets.map(async (url) => {
    try {
      const response = await fetch(url.href);
      if (!isStorablePage(response, url.pathname)) return;
      const html = await response.clone().text();
      await storePage(url.href, response);
      for (const asset of assetUrlsIn(html)) assets.add(asset);
    } catch { /* offline or failing route: skip it, the next visit will store it */ }
  }));
  await warmAssets(assets);
}
