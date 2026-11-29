import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CACHE_PREFIX, cacheName, precacheList, serviceWorkerSource } from '../../../sw-build';
import { shouldRegisterServiceWorker } from '../../../src/ui/app/offline';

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
  it('replaces the old cache when a new version activates', async () => {
    const listeners: Record<string, (e: unknown) => void> = {};
    const store = new Map<string, Map<string, string>>([
      ['gigi-old', new Map()],
      ['other-app', new Map()],
      ['gigi-abc', new Map()],
    ]);
    const self = {
      addEventListener: (type: string, fn: (e: unknown) => void) => (listeners[type] = fn),
      clients: { claim: async () => {} },
      location: { origin: 'http://x' },
      registration: { scope: 'http://x/' },
    };
    const caches = {
      keys: async () => [...store.keys()],
      delete: async (k: string) => store.delete(k),
    };
    new Function('self', 'caches', source)(self, caches);
    let done: Promise<unknown> = Promise.resolve();
    listeners['activate']!({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
    expect([...store.keys()].sort()).toEqual(['gigi-abc', 'other-app']);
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
    const offenders = sources.filter((f) =>
      /https?:\/\/(?!www\.w3\.org)/.test(readFileSync(f, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});
