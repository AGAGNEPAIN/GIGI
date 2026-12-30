import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ACTIVE_MARKER,
  CACHE_PREFIX,
  SKIP_WAITING_MESSAGE,
  cacheName,
  precacheList,
  serviceWorkerSource,
} from '../../../sw-build';
import {
  SKIP_WAITING,
  activateWaitingWorker,
  reloadOnControllerChange,
  shouldRegisterServiceWorker,
  watchForWaitingWorker,
  type RegistrationLike,
  type WorkerLike,
} from '../../../src/ui/app/offline';

type Store = Map<string, Map<string, string>>;

/** Runs the generated worker against a fake `self` and fake Cache Storage, and exposes its events. */
function loadWorker(source: string, store: Store) {
  const listeners: Record<string, (e: unknown) => void> = {};
  const state = { skipped: 0, claimed: 0 };
  const self = {
    addEventListener: (type: string, fn: (e: unknown) => void) => (listeners[type] = fn),
    skipWaiting: () => void state.skipped++,
    clients: { claim: async () => void state.claimed++ },
    location: { origin: 'http://x' },
    registration: { scope: 'http://x/' },
  };
  const cacheOf = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const entries = store.get(name)!;
    const key = (r: unknown) => (typeof r === 'string' ? r : (r as { url: string }).url);
    return {
      match: async (r: unknown) => {
        const hit = entries.get(key(r));
        return hit === undefined ? undefined : new Response(hit);
      },
      put: async (r: unknown, response: Response) =>
        void entries.set(key(r), await response.text()),
      addAll: async () => {},
    };
  };
  const caches = {
    open: async (name: string) => cacheOf(name),
    keys: async () => [...store.keys()],
    delete: async (k: string) => store.delete(k),
    match: async (r: unknown) => {
      for (const name of store.keys()) {
        const hit = await cacheOf(name).match(r);
        if (hit) return hit;
      }
      return undefined;
    },
  };
  const Request = class {
    constructor(public url: string) {}
  };
  new Function('self', 'caches', 'Request', 'Response', 'fetch', source)(
    self,
    caches,
    Request,
    Response,
    async () => new Response('network'),
  );
  const run = async (type: string, event: Record<string, unknown> = {}) => {
    let done: Promise<unknown> = Promise.resolve();
    listeners[type]!({ ...event, waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
  };
  return {
    ...state,
    get skipped() {
      return state.skipped;
    },
    get claimed() {
      return state.claimed;
    },
    install: () => run('install'),
    activate: () => run('activate'),
    message: (data: unknown) => listeners['message']!({ data }),
    fetch: async (path: string): Promise<Response | undefined> => {
      let response: Promise<Response> | undefined;
      listeners['fetch']!({
        request: { method: 'GET', url: `http://x${path}`, mode: 'cors' },
        respondWith: (p: Promise<Response>) => (response = p),
      });
      return response;
    },
  };
}

describe('precache list', () => {
  it('is sorted, uses forward slashes, and leaves out the service worker and source maps', () => {
    expect(
      precacheList(['sw.js', 'index.html', 'assets/b.js', 'assets/a.js', 'assets/a.js.map']),
    ).toEqual(['assets/a.js', 'assets/b.js', 'index.html']);
  });
});

describe('cache name', () => {
  const a = { path: 'index.html', hash: '1' };
  const b = { path: 'assets/app.js', hash: '2' };
  it('does not depend on the order of the files', () => {
    expect(cacheName([a, b])).toBe(cacheName([b, a]));
  });
  it('is stable for the same build and changes with a new build', () => {
    expect(cacheName([a, b])).toBe(cacheName([a, b]));
    expect(cacheName([a, { ...b, hash: '3' }])).not.toBe(cacheName([a, b]));
    expect(cacheName([a, b, { path: 'new.css', hash: '4' }])).not.toBe(cacheName([a, b]));
  });
  it('starts with the app prefix, so old versions can be told apart from foreign caches', () => {
    expect(cacheName([a])).toMatch(new RegExp(`^${CACHE_PREFIX}[0-9a-f]{12}$`));
  });
});

describe('service worker source', () => {
  const source = serviceWorkerSource('gigi-abc', ['./index.html', './assets/app.js']);
  it('is valid JavaScript carrying the cache name and every file', () => {
    expect(() => new Function(source)).not.toThrow();
    expect(source).toContain('"gigi-abc"');
    expect(source).toContain('"./assets/app.js"');
  });
  it('cleans old caches and serves navigations from the cached shell', () => {
    expect(source).toContain('caches.delete');
    expect(source).toContain("request.mode === 'navigate'");
  });
  it('never takes over by itself: no skipWaiting on install, only on the page message', async () => {
    const worker = loadWorker(source, new Map([['gigi-abc', new Map()]]));
    expect(source.match(/skipWaiting/g)).toHaveLength(1);
    await worker.install();
    expect(worker.skipped).toBe(0);
    worker.message({ type: 'something-else' });
    expect(worker.skipped).toBe(0);
    worker.message({ type: SKIP_WAITING_MESSAGE });
    expect(worker.skipped).toBe(1);
  });

  it('claims the page when it activates (first install: no waiting, the page is controlled at once)', async () => {
    const worker = loadWorker(source, new Map());
    await worker.activate();
    expect(worker.claimed).toBe(1);
  });

  it('keeps the previous version cache for one generation, and any foreign cache', async () => {
    const store: Store = new Map([
      ['gigi-older', new Map()],
      ['gigi-old', new Map([['/assets/chunk-1.js', 'old chunk']]) as Map<string, string>],
      ['other-app', new Map()],
      ['gigi-abc', new Map()],
      [ACTIVE_MARKER, new Map([['active', 'gigi-old']])],
    ]);
    const worker = loadWorker(source, store);
    await worker.activate();
    expect([...store.keys()].sort()).toEqual(
      ['gigi-abc', 'gigi-old', 'other-app', ACTIVE_MARKER].sort(),
    );
    expect(store.get(ACTIVE_MARKER)!.get('active')).toBe('gigi-abc');
    // The next update drops the generation before the previous one.
    const next = loadWorker(serviceWorkerSource('gigi-def', []), store);
    store.set('gigi-def', new Map());
    await next.activate();
    expect([...store.keys()].sort()).toEqual(
      ['gigi-abc', 'gigi-def', 'other-app', ACTIVE_MARKER].sort(),
    );
  });

  it('serves a file of the previous version when the new cache lacks it (lazy chunk of an open tab)', async () => {
    const store: Store = new Map([
      ['gigi-old', new Map([['http://x/assets/chunk-1.js', 'old chunk']])],
      ['gigi-abc', new Map([['http://x/assets/chunk-2.js', 'new chunk']])],
    ]);
    const worker = loadWorker(source, store);
    const body = async (path: string) => (await worker.fetch(path))?.text();
    expect(await body('/assets/chunk-2.js')).toBe('new chunk');
    expect(await body('/assets/chunk-1.js')).toBe('old chunk');
  });
});

describe('waiting worker detection', () => {
  const fakeWorker = (state = 'installed'): WorkerLike & { fire: () => void; sent: unknown[] } => {
    let listener = () => {};
    const sent: unknown[] = [];
    return {
      state,
      sent,
      postMessage: (m) => sent.push(m),
      addEventListener: (_t, l) => (listener = l),
      fire: () => listener(),
    };
  };
  const fakeRegistration = (waiting: WorkerLike | null = null) => {
    let onFound = () => {};
    const registration: RegistrationLike & { installing: WorkerLike | null; found: () => void } = {
      waiting,
      installing: null,
      addEventListener: (_t, l) => (onFound = l),
      found: () => onFound(),
    };
    return registration;
  };

  it('reports a worker already waiting when the page has a controller', () => {
    const waiting = fakeWorker();
    const seen: unknown[] = [];
    watchForWaitingWorker(
      fakeRegistration(waiting),
      () => true,
      (w) => seen.push(w),
    );
    expect(seen).toEqual([waiting]);
  });

  it('reports nothing at the first install (no controller yet)', () => {
    const installing = fakeWorker('installing');
    const registration = fakeRegistration();
    const seen: unknown[] = [];
    watchForWaitingWorker(
      registration,
      () => false,
      (w) => seen.push(w),
    );
    registration.installing = installing;
    registration.found();
    installing.state = 'installed';
    installing.fire();
    expect(seen).toEqual([]);
  });

  it('reports a new version once it is installed and waits', () => {
    const installing = fakeWorker('installing');
    const registration = fakeRegistration();
    const seen: unknown[] = [];
    watchForWaitingWorker(
      registration,
      () => true,
      (w) => seen.push(w),
    );
    registration.installing = installing;
    registration.found();
    installing.fire(); // still installing: not yet
    expect(seen).toEqual([]);
    installing.state = 'installed';
    installing.fire();
    expect(seen).toEqual([installing]);
  });

  it('asks the waiting worker to activate with the agreed message', () => {
    const worker = fakeWorker();
    activateWaitingWorker(worker);
    expect(worker.sent).toEqual([{ type: SKIP_WAITING_MESSAGE }]);
    expect(SKIP_WAITING).toBe(SKIP_WAITING_MESSAGE);
  });
});

describe('reload on controller change', () => {
  const target = (controller: unknown) => {
    let listener = () => {};
    return {
      controller,
      addEventListener: (_t: 'controllerchange', l: () => void) => (listener = l),
      change(next: unknown) {
        this.controller = next;
        listener();
      },
    };
  };
  it('reloads once when a new worker takes over a controlled page', () => {
    const t = target({});
    let reloads = 0;
    reloadOnControllerChange(t, () => reloads++);
    t.change({});
    t.change({});
    expect(reloads).toBe(1);
  });
  it('does not reload at the first install, when the worker claims a page that had none', () => {
    const t = target(null);
    let reloads = 0;
    reloadOnControllerChange(t, () => reloads++);
    t.change({});
    expect(reloads).toBe(0);
  });
  it('still reloads on the next update of a page that was claimed at the first install', () => {
    const t = target(null);
    let reloads = 0;
    reloadOnControllerChange(t, () => reloads++);
    t.change({}); // first install claims the page
    t.change({}); // an update takes over
    expect(reloads).toBe(1);
  });
});

describe('registration', () => {
  it('only happens in production builds of a browser with service workers', () => {
    expect(shouldRegisterServiceWorker({ prod: true, supported: true })).toBe(true);
    expect(shouldRegisterServiceWorker({ prod: false, supported: true })).toBe(false);
    expect(shouldRegisterServiceWorker({ prod: true, supported: false })).toBe(false);
  });
});

describe('the app makes no network call', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? files(p) : [p];
    });
  const sources = files('src').filter((f) => /\.(ts|svelte)$/.test(f));

  it('uses no fetch, XMLHttpRequest, WebSocket, EventSource or beacon', () => {
    const offenders = sources.filter((f) =>
      /\b(fetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon)/.test(
        readFileSync(f, 'utf8'),
      ),
    );
    expect(offenders).toEqual([]);
  });
  it('points to no remote address (fonts and the rest are bundled)', () => {
    // The links of the privacy page: pages the user may open, never ones the app calls.
    const LINKS =
      /'https:\/\/(github\.com\/AGAGNEPAIN\/GIGI\/issues|policies\.google\.com\/(privacy|terms))'/g;
    const offenders = sources.filter((f) =>
      /https?:\/\/(?!www\.w3\.org)/.test(readFileSync(f, 'utf8').replace(LINKS, '')),
    );
    expect(offenders).toEqual([]);
  });
});
