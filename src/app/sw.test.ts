import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Offline-foundation spec A. public/sw.js is a plain file (not bundled), so
 * these tests execute it in a vm sandbox against in-memory fakes of the Cache
 * API and `fetch`, then drive its install / activate / fetch / message
 * listeners exactly as a browser would.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const swPath = join(root, 'public', 'sw.js');
const ORIGIN = 'https://habibit.test';

interface Stored { response: Response }

class FakeCache {
  store = new Map<string, Stored>();
  async match(request: string | { url: string }) {
    const key = typeof request === 'string' ? request : request.url;
    const hit = this.store.get(new URL(key, ORIGIN).href);
    return hit ? hit.response.clone() : undefined;
  }
  async put(request: string | { url: string }, response: Response) {
    const key = typeof request === 'string' ? request : request.url;
    this.store.set(new URL(key, ORIGIN).href, { response });
  }
  async add(request: string) {
    const response = await fetchMock(new URL(request, ORIGIN).href);
    if (!response.ok) throw new TypeError('Request failed');
    await this.put(request, response);
  }
  async keys() {
    return [...this.store.keys()].map((url) => ({ url }));
  }
  async delete(request: string | { url: string }) {
    const key = typeof request === 'string' ? request : request.url;
    return this.store.delete(new URL(key, ORIGIN).href);
  }
}

class FakeCacheStorage {
  caches = new Map<string, FakeCache>();
  async open(name: string) {
    if (!this.caches.has(name)) this.caches.set(name, new FakeCache());
    return this.caches.get(name)!;
  }
  async keys() { return [...this.caches.keys()]; }
  async delete(name: string) { return this.caches.delete(name); }
}

let fetchMock: (input: unknown) => Promise<Response>;

interface FakeResponseInit {
  status?: number;
  url?: string;
  redirected?: boolean;
  type?: ResponseType;
  contentType?: string;
}

function respond(body: string, init: FakeResponseInit = {}): Response {
  const status = init.status ?? 200;
  // `Response` rejects status 0 (opaque redirects); build a 200 and override.
  const response = new Response(body, {
    status: status === 0 ? 200 : status,
    headers: { 'content-type': init.contentType ?? 'text/html; charset=utf-8' },
  });
  if (status === 0) {
    Object.defineProperty(response, 'status', { value: 0 });
    Object.defineProperty(response, 'ok', { value: false });
  }
  Object.defineProperty(response, 'url', { value: init.url ?? '' });
  Object.defineProperty(response, 'redirected', { value: init.redirected ?? false });
  Object.defineProperty(response, 'type', { value: init.type ?? 'basic' });
  return response;
}

interface FakeEvent {
  request?: unknown;
  data?: unknown;
  respondWith?: (p: Promise<Response>) => void;
  waitUntil: (p: Promise<unknown>) => void;
  responded?: Promise<Response>;
  waiting: Promise<unknown>[];
}

type Listener = (event: FakeEvent) => void;

function loadWorker() {
  const listeners = new Map<string, Listener>();
  const cacheStorage = new FakeCacheStorage();
  const skipWaiting = vi.fn(async () => undefined);
  const claim = vi.fn(async () => undefined);
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: Listener) => { listeners.set(type, fn); },
    skipWaiting,
    clients: { claim },
  };
  const sandbox = {
    self,
    caches: cacheStorage,
    fetch: (input: unknown) => fetchMock(input),
    URL,
    Response,
    Headers,
    Promise,
    // late-bound so vi.useFakeTimers() can take over
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    console,
  };
  vm.runInNewContext(readFileSync(swPath, 'utf8'), sandbox, { filename: 'sw.js' });

  const dispatch = async (type: string, partial: Partial<FakeEvent> = {}) => {
    const event: FakeEvent = { waiting: [], waitUntil(p) { this.waiting.push(p); }, ...partial };
    event.respondWith = (p) => { event.responded = p; };
    const listener = listeners.get(type);
    if (!listener) throw new Error(`no ${type} listener`);
    listener(event);
    await Promise.all(event.waiting);
    return event;
  };

  const navigate = (path: string) => ({
    url: new URL(path, ORIGIN).href,
    method: 'GET',
    mode: 'navigate',
    headers: new Headers(),
  });
  const asset = (path: string, headers: Record<string, string> = {}) => ({
    url: new URL(path, ORIGIN).href,
    method: 'GET',
    mode: 'no-cors',
    headers: new Headers(headers),
  });

  /** Dispatches a fetch and resolves the response plus background cache work. */
  const request = async (req: ReturnType<typeof navigate>) => {
    const event = await dispatch('fetch', { request: req });
    if (!event.responded) return { event, response: null as Response | null };
    const response = await event.responded;
    await Promise.all(event.waiting);
    return { event, response };
  };

  return { listeners, cacheStorage, skipWaiting, claim, dispatch, navigate, asset, request };
}

const PAGES = 'habibit-pages';
const STATIC = 'habibit-static';
const SHELL = 'habibit-shell';

beforeEach(() => {
  fetchMock = async () => { throw new TypeError('offline'); };
});
afterEach(() => { vi.useRealTimers(); });

describe('service worker files', () => {
  it('ships an offline page and a real icon behind every manifest entry', () => {
    expect(existsSync(join(root, 'public', 'offline.html'))).toBe(true);
    for (const icon of ['icon-192.png', 'icon-512.png', 'maskable-512.png']) {
      expect(existsSync(join(root, 'public', 'icons', icon))).toBe(true);
    }
  });

  it('offline page is self-contained: no script, no external requests', () => {
    const html = readFileSync(join(root, 'public', 'offline.html'), 'utf8');
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/https?:\/\//i);
    expect(html).toContain('href="/home"');
  });
});

describe('install', () => {
  it('precaches the offline page and the app icons, then activates immediately', async () => {
    fetchMock = async (input) => respond(`body of ${String(input)}`);
    const sw = loadWorker();
    await sw.dispatch('install');
    const shell = await sw.cacheStorage.open(SHELL);
    expect(await shell.match('/offline.html')).toBeDefined();
    const statics = await sw.cacheStorage.open(STATIC);
    expect(await statics.match('/icons/icon-192.png')).toBeDefined();
    expect(await statics.match('/icons/icon-512.png')).toBeDefined();
    expect(sw.skipWaiting).toHaveBeenCalled();
  });

  it('does NOT precache any authenticated page (the login page must never become /home)', async () => {
    fetchMock = async (input) => respond(`body of ${String(input)}`);
    const sw = loadWorker();
    await sw.dispatch('install');
    expect(sw.cacheStorage.caches.has(PAGES) ? (await sw.cacheStorage.open(PAGES)).store.size : 0).toBe(0);
  });

  it('fails the install when the offline page cannot be fetched, so a broken worker never takes over', async () => {
    fetchMock = async () => respond('nope', { status: 404 });
    const sw = loadWorker();
    const event = await sw.dispatch('install', {}).catch((error: unknown) => error);
    expect(event).toBeInstanceOf(TypeError);
    expect(sw.skipWaiting).not.toHaveBeenCalled();
  });
});

describe('activate', () => {
  it('deletes legacy habibit-v1 caches, keeps current ones and claims clients', async () => {
    const sw = loadWorker();
    for (const name of ['habibit-v1-shell', 'habibit-v1-runtime', PAGES, STATIC, SHELL, 'someone-elses']) {
      await sw.cacheStorage.open(name);
    }
    await sw.dispatch('activate');
    const left = await sw.cacheStorage.keys();
    expect(left.sort()).toEqual([PAGES, SHELL, STATIC, 'someone-elses'].sort());
    expect(sw.claim).toHaveBeenCalled();
  });
});

describe('requests the worker must not touch', () => {
  it.each([
    ['non-GET', { ...loadWorkerRequest('/home'), method: 'POST' }],
    ['cross-origin', { url: 'https://example.com/a.js', method: 'GET', mode: 'no-cors', headers: new Headers() }],
    ['API', loadWorkerRequest('/api/recommend')],
    ['auth API', loadWorkerRequest('/api/auth/session')],
    ['RSC header', loadWorkerRequest('/habits', { RSC: '1' }, 'cors')],
    ['_rsc query', loadWorkerRequest('/habits?_rsc=abc', {}, 'cors')],
    ['manifest', loadWorkerRequest('/manifest.webmanifest')],
    ['arbitrary same-origin file', loadWorkerRequest('/whatever.json')],
  ])('ignores %s', async (_label, req) => {
    const sw = loadWorker();
    const { response } = await sw.request(req as ReturnType<typeof sw.navigate>);
    expect(response).toBeNull();
  });
});

function loadWorkerRequest(path: string, headers: Record<string, string> = {}, mode = 'no-cors') {
  return { url: new URL(path, ORIGIN).href, method: 'GET', mode, headers: new Headers(headers) };
}

describe('navigations', () => {
  it('returns the network page and stores it under its own URL', async () => {
    fetchMock = async (input) => respond('<h1>habits</h1>', { url: String((input as { url: string }).url) });
    const sw = loadWorker();
    const { response } = await sw.request(sw.navigate('/habits'));
    expect(await response!.text()).toBe('<h1>habits</h1>');
    const pages = await sw.cacheStorage.open(PAGES);
    expect(await (await pages.match('/habits'))!.text()).toBe('<h1>habits</h1>');
    expect(await pages.match('/home')).toBeUndefined();
  });

  it.each([
    ['a redirected response', { redirected: true, url: `${ORIGIN}/login` }],
    ['a server error', { status: 500 }],
    ['a non-HTML body', { contentType: 'application/json' }],
    ['an opaque redirect', { type: 'opaqueredirect' as ResponseType, status: 0 }],
  ])('never stores %s', async (_label, init) => {
    fetchMock = async () => respond('x', init as FakeResponseInit);
    const sw = loadWorker();
    await sw.request(sw.navigate('/habits'));
    const pages = await sw.cacheStorage.open(PAGES);
    expect(pages.store.size).toBe(0);
  });

  it('never stores the login page, even on a clean 200', async () => {
    fetchMock = async () => respond('<h1>login</h1>');
    const sw = loadWorker();
    await sw.request(sw.navigate('/login'));
    const pages = await sw.cacheStorage.open(PAGES);
    expect(pages.store.size).toBe(0);
  });

  it('passes an opaque redirect straight through so signed-out users reach /login', async () => {
    const redirect = respond('', { type: 'opaqueredirect', status: 0 });
    fetchMock = async () => redirect;
    const sw = loadWorker();
    const { response } = await sw.request(sw.navigate('/home'));
    expect(response).toBe(redirect);
  });

  it('offline: serves the cached copy of THAT route, not /home', async () => {
    const sw = loadWorker();
    const pages = await sw.cacheStorage.open(PAGES);
    await pages.put('/calendar', respond('<h1>calendar</h1>'));
    await pages.put('/home', respond('<h1>home</h1>'));
    const { response } = await sw.request(sw.navigate('/calendar'));
    expect(await response!.text()).toBe('<h1>calendar</h1>');
  });

  it('offline with no cached copy: serves the offline page, never another route', async () => {
    const sw = loadWorker();
    const shell = await sw.cacheStorage.open(SHELL);
    await shell.put('/offline.html', respond('<h1>offline</h1>'));
    const pages = await sw.cacheStorage.open(PAGES);
    await pages.put('/home', respond('<h1>home</h1>'));
    const { response } = await sw.request(sw.navigate('/insights'));
    expect(await response!.text()).toBe('<h1>offline</h1>');
  });

  it('offline with nothing cached at all: fails as a network error instead of throwing', async () => {
    const sw = loadWorker();
    const { response } = await sw.request(sw.navigate('/insights'));
    expect(response!.type).toBe('error');
  });

  it('slow network with a cached copy: falls back to the cache after the timeout', async () => {
    vi.useFakeTimers();
    fetchMock = () => new Promise<Response>(() => undefined);   // never settles
    const sw = loadWorker();
    const pages = await sw.cacheStorage.open(PAGES);
    await pages.put('/habits', respond('<h1>cached habits</h1>'));
    const event = await sw.dispatch('fetch', { request: sw.navigate('/habits') });
    const pending = event.responded!;
    await vi.advanceTimersByTimeAsync(3100);
    expect(await (await pending).text()).toBe('<h1>cached habits</h1>');
  });

  it('slow network with NO cached copy: keeps waiting for the network', async () => {
    vi.useFakeTimers();
    let release: (r: Response) => void = () => undefined;
    fetchMock = () => new Promise<Response>((resolve) => { release = resolve; });
    const sw = loadWorker();
    const event = await sw.dispatch('fetch', { request: sw.navigate('/habits') });
    await vi.advanceTimersByTimeAsync(10_000);
    release(respond('<h1>late</h1>'));
    expect(await (await event.responded!).text()).toBe('<h1>late</h1>');
  });

  it('server error with a cached copy: serves the cache', async () => {
    fetchMock = async () => respond('boom', { status: 503 });
    const sw = loadWorker();
    const pages = await sw.cacheStorage.open(PAGES);
    await pages.put('/habits', respond('<h1>cached habits</h1>'));
    const { response } = await sw.request(sw.navigate('/habits'));
    expect(await response!.text()).toBe('<h1>cached habits</h1>');
  });

  it('keeps the page cache bounded, dropping the oldest entries', async () => {
    fetchMock = async () => respond('<p>page</p>');
    const sw = loadWorker();
    for (let i = 0; i < 65; i += 1) await sw.request(sw.navigate(`/today/2026-01-${i}`));
    const pages = await sw.cacheStorage.open(PAGES);
    expect(pages.store.size).toBe(60);
    expect(await pages.match('/today/2026-01-0')).toBeUndefined();
    expect(await pages.match('/today/2026-01-64')).toBeDefined();
  });
});

describe('static assets', () => {
  it('serves a cached asset without touching the network', async () => {
    const sw = loadWorker();
    const statics = await sw.cacheStorage.open(STATIC);
    await statics.put('/_next/static/chunks/a-123.js', respond('cached', { contentType: 'text/javascript' }));
    fetchMock = async () => { throw new Error('network must not be used'); };
    const { response } = await sw.request(sw.asset('/_next/static/chunks/a-123.js'));
    expect(await response!.text()).toBe('cached');
  });

  it('fetches and stores a missing asset', async () => {
    fetchMock = async () => respond('fresh', { contentType: 'text/javascript' });
    const sw = loadWorker();
    const { response } = await sw.request(sw.asset('/_next/static/chunks/b-456.js'));
    expect(await response!.text()).toBe('fresh');
    const statics = await sw.cacheStorage.open(STATIC);
    expect(await (await statics.match('/_next/static/chunks/b-456.js'))!.text()).toBe('fresh');
  });

  it('also caches icons', async () => {
    fetchMock = async () => respond('png', { contentType: 'image/png' });
    const sw = loadWorker();
    await sw.request(sw.asset('/icons/icon-192.png'));
    const statics = await sw.cacheStorage.open(STATIC);
    expect(await statics.match('/icons/icon-192.png')).toBeDefined();
  });

  it('does not store failures or partial responses', async () => {
    const sw = loadWorker();
    fetchMock = async () => respond('missing', { status: 404 });
    await sw.request(sw.asset('/_next/static/chunks/missing.js'));
    fetchMock = async () => respond('part', { status: 206 });
    await sw.request(sw.asset('/_next/static/chunks/partial.js'));
    const statics = await sw.cacheStorage.open(STATIC);
    expect(statics.store.size).toBe(0);
  });

  it('offline and uncached: answers with a network error instead of throwing', async () => {
    const sw = loadWorker();
    const { response } = await sw.request(sw.asset('/_next/static/chunks/c-789.js'));
    expect(response!.type).toBe('error');
  });

  it('keeps the static cache bounded', async () => {
    fetchMock = async () => respond('js', { contentType: 'text/javascript' });
    const sw = loadWorker();
    for (let i = 0; i < 305; i += 1) await sw.request(sw.asset(`/_next/static/chunks/f-${i}.js`));
    const statics = await sw.cacheStorage.open(STATIC);
    expect(statics.store.size).toBe(300);
    expect(await statics.match('/_next/static/chunks/f-0.js')).toBeUndefined();
    expect(await statics.match('/_next/static/chunks/f-304.js')).toBeDefined();
  });
});

describe('warm-pages message', () => {
  it('stores good pages and skips redirects, errors and the login page', async () => {
    fetchMock = async (input) => {
      const url = new URL(String(typeof input === 'string' ? input : (input as { url: string }).url));
      if (url.pathname === '/habits') return respond('<h1>habits</h1>');
      if (url.pathname === '/calendar') return respond('<h1>login</h1>', { redirected: true });
      if (url.pathname === '/insights') return respond('err', { status: 500 });
      throw new TypeError('offline');
    };
    const sw = loadWorker();
    await sw.dispatch('message', {
      data: { type: 'warm-pages', paths: ['/habits', '/calendar', '/insights', '/settings', '/login'] },
    });
    const pages = await sw.cacheStorage.open(PAGES);
    expect([...pages.store.keys()]).toEqual([`${ORIGIN}/habits`]);
  });

  it('refuses cross-origin, protocol-relative, API and malformed paths', async () => {
    const fetched: string[] = [];
    fetchMock = async (input) => {
      fetched.push(String(typeof input === 'string' ? input : (input as { url: string }).url));
      return respond('<p>ok</p>');
    };
    const sw = loadWorker();
    await sw.dispatch('message', {
      data: {
        type: 'warm-pages',
        // '/\\evil.example/x' parses to https://evil.example/x (backslash = slash)
        paths: ['https://evil.example/x', '//evil.example/x', '/\\evil.example/x', '/api/recommend', 42, null, '', 'habits', '/ok'],
      },
    });
    expect(fetched).toEqual([`${ORIGIN}/ok`]);
  });

  it('caps how many pages one message can warm', async () => {
    const fetched: string[] = [];
    fetchMock = async (input) => { fetched.push(String(input)); return respond('<p>ok</p>'); };
    const sw = loadWorker();
    await sw.dispatch('message', {
      data: { type: 'warm-pages', paths: Array.from({ length: 100 }, (_, i) => `/p${i}`) },
    });
    expect(fetched.length).toBe(30);
  });

  describe('route assets (a page whose scripts are missing crashes offline)', () => {
    const PAGE_HTML = [
      '<html><head>',
      '<link rel="stylesheet" href="/_next/static/css/app-1.css">',
      '<link rel="preload" href="/_next/static/media/font-1.woff2" as="font">',
      '</head><body>',
      '<script src="/_next/static/chunks/app/challenges/page-aa.js" async></script>',
      '<script src="/_next/static/chunks/app/today/%5Bdate%5D/page-bb.js" async></script>',
      // flight payload: escaped strings, no leading /_next/
      '<script>self.__next_f.push([1,"[\\"static/chunks/lazy-cc.js\\",\\"static/chunks/lazy-cc.js\\"]"])</script>',
      '<a href="/_next/image?url=x">not an asset</a>',
      '<script src="https://cdn.example.com/_next/static/chunks/evil.js"></script>',
      '</body></html>',
    ].join('\n');

    it('fetches and stores the scripts, styles and fonts a warmed page references', async () => {
      const fetched: string[] = [];
      fetchMock = async (input) => {
        const url = String(typeof input === 'string' ? input : (input as { url: string }).url);
        fetched.push(url);
        if (url.endsWith('/challenges')) return respond(PAGE_HTML);
        return respond('asset', { contentType: 'text/javascript' });
      };
      const sw = loadWorker();
      await sw.dispatch('message', { data: { type: 'warm-pages', paths: ['/challenges'] } });
      const statics = await sw.cacheStorage.open(STATIC);
      expect([...statics.store.keys()].map((k) => k.replace(ORIGIN, '')).sort()).toEqual([
        '/_next/static/chunks/app/challenges/page-aa.js',
        '/_next/static/chunks/app/today/%5Bdate%5D/page-bb.js',
        '/_next/static/chunks/lazy-cc.js',
        '/_next/static/css/app-1.css',
        '/_next/static/media/font-1.woff2',
      ]);
      expect(fetched.some((u) => u.includes('cdn.example.com'))).toBe(false);
      expect(fetched.filter((u) => u.endsWith('lazy-cc.js')).length).toBe(1);   // de-duplicated
    });

    it('does not refetch an asset that is already cached', async () => {
      const fetched: string[] = [];
      fetchMock = async (input) => {
        const url = String(typeof input === 'string' ? input : (input as { url: string }).url);
        fetched.push(url);
        return url.endsWith('/challenges') ? respond(PAGE_HTML) : respond('asset', { contentType: 'text/javascript' });
      };
      const sw = loadWorker();
      const statics = await sw.cacheStorage.open(STATIC);
      await statics.put('/_next/static/css/app-1.css', respond('css', { contentType: 'text/css' }));
      await sw.dispatch('message', { data: { type: 'warm-pages', paths: ['/challenges'] } });
      expect(fetched.some((u) => u.endsWith('app-1.css'))).toBe(false);
    });

    it('still stores the page when an asset fails, and skips the failed asset', async () => {
      fetchMock = async (input) => {
        const url = String(typeof input === 'string' ? input : (input as { url: string }).url);
        if (url.endsWith('/challenges')) return respond(PAGE_HTML);
        if (url.endsWith('page-aa.js')) throw new TypeError('network');
        if (url.endsWith('page-bb.js')) return respond('gone', { status: 404 });
        return respond('asset', { contentType: 'text/javascript' });
      };
      const sw = loadWorker();
      await sw.dispatch('message', { data: { type: 'warm-pages', paths: ['/challenges'] } });
      const pages = await sw.cacheStorage.open(PAGES);
      expect(await pages.match('/challenges')).toBeDefined();
      const statics = await sw.cacheStorage.open(STATIC);
      const keys = [...statics.store.keys()].map((k) => k.replace(ORIGIN, ''));
      expect(keys).not.toContain('/_next/static/chunks/app/challenges/page-aa.js');
      expect(keys).not.toContain('/_next/static/chunks/app/today/%5Bdate%5D/page-bb.js');
      expect(keys).toContain('/_next/static/css/app-1.css');
    });

    it('caps how many assets one warm pass downloads', async () => {
      const many = Array.from({ length: 400 }, (_, i) => `<script src="/_next/static/chunks/c-${i}.js"></script>`).join('');
      const fetched: string[] = [];
      fetchMock = async (input) => {
        const url = String(typeof input === 'string' ? input : (input as { url: string }).url);
        fetched.push(url);
        return url.endsWith('/big') ? respond(`<html>${many}</html>`) : respond('js', { contentType: 'text/javascript' });
      };
      const sw = loadWorker();
      await sw.dispatch('message', { data: { type: 'warm-pages', paths: ['/big'] } });
      expect(fetched.filter((u) => u.includes('/_next/static/')).length).toBe(150);
    });

    it('stores no assets for a page that was itself rejected (redirect to login)', async () => {
      fetchMock = async () => respond(PAGE_HTML, { redirected: true });
      const sw = loadWorker();
      await sw.dispatch('message', { data: { type: 'warm-pages', paths: ['/challenges'] } });
      const statics = await sw.cacheStorage.open(STATIC);
      expect(statics.store.size).toBe(0);
    });
  });

  it('ignores unknown or malformed messages', async () => {
    fetchMock = async () => { throw new Error('should not fetch'); };
    const sw = loadWorker();
    await sw.dispatch('message', { data: 'hello' });
    await sw.dispatch('message', { data: { type: 'nope' } });
    await sw.dispatch('message', { data: { type: 'warm-pages', paths: 'not-an-array' } });
    await sw.dispatch('message', { data: null });
  });
});
