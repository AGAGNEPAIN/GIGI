import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

/** Prefix of every cache this app owns: any other cache is left alone, any older "gigi-" cache is deleted. */
export const CACHE_PREFIX = 'gigi-';

/** The service worker itself is never precached (the browser updates it on its own). */
const SKIPPED = new Set(['sw.js']);

/** Files to precache, as paths relative to the app root, sorted, with the service worker left out. */
export function precacheList(files: readonly string[]): string[] {
  return files
    .map((f) => f.split(sep).join('/'))
    .filter((f) => !SKIPPED.has(f) && !f.endsWith('.map'))
    .sort();
}

/** Cache name derived from the content of the build: a new build always gets a new name. */
export function cacheName(entries: readonly { path: string; hash: string }[]): string {
  const h = createHash('sha256');
  for (const e of [...entries].sort((a, b) => (a.path < b.path ? -1 : 1)))
    h.update(`${e.path}:${e.hash}\n`);
  return `${CACHE_PREFIX}${h.digest('hex').slice(0, 12)}`;
}

/** Name of the marker cache that remembers which cache the active worker serves (not a "gigi-" cache: never deleted by name). */
export const ACTIVE_MARKER = 'gigi:active';

/** Message the page posts to a waiting worker to let it take over. */
export const SKIP_WAITING_MESSAGE = 'SKIP_WAITING';

/**
 * Source of the service worker for a given cache name and URL list (plain JavaScript, no dependency).
 *
 * Updates: a new worker installs its cache and then WAITS (the open tabs keep running the version they loaded). The
 * page offers "Recharger"; its message makes the worker take over. The very first install has no active worker to
 * wait for, so it activates at once. The cache of the previous version is kept for one generation, so an open tab can
 * still load a hashed lazy chunk until it reloads.
 */
export function serviceWorkerSource(name: string, urls: readonly string[]): string {
  return `// Generated at build time. Cache: ${name}
const CACHE = ${JSON.stringify(name)};
const PREFIX = ${JSON.stringify(CACHE_PREFIX)};
const MARKER = ${JSON.stringify(ACTIVE_MARKER)};
const FILES = ${JSON.stringify(urls)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === ${JSON.stringify(SKIP_WAITING_MESSAGE)}) self.skipWaiting();
});

// Keeps this version's cache and the one the previous worker served; deletes every older "gigi-" cache.
async function cleanUp() {
  const marker = await caches.open(MARKER);
  const previousResponse = await marker.match('active');
  const previous = previousResponse ? await previousResponse.text() : '';
  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter((k) => k.startsWith(PREFIX) && k !== CACHE && k !== previous)
      .map((k) => caches.delete(k)),
  );
  await marker.put('active', new Response(CACHE));
}

self.addEventListener('activate', (event) => {
  event.waitUntil(cleanUp().then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      if (request.mode === 'navigate') {
        // Every route is the same page: serve the shell, whatever the query or the hash.
        const shell = await cache.match(new URL('./index.html', self.registration.scope).href, {
          ignoreVary: true,
        });
        return shell || fetch(request);
      }
      const hit = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
      if (hit) return hit;
      // A tab still running the previous version asks for its own hashed files: the previous cache has them.
      const older = await caches.match(request, { ignoreSearch: true, ignoreVary: true });
      return older || fetch(request);
    }),
  );
});
`;
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

/** Vite plugin: after the build, writes dist/sw.js listing every built file under a content-derived cache name. */
export function serviceWorkerPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'gigi-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = join(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = precacheList(walk(outDir).map((f) => relative(outDir, f)));
      const entries = files.map((path) => ({
        path,
        hash: createHash('sha256')
          .update(readFileSync(join(outDir, path)))
          .digest('hex'),
      }));
      const urls = files.map((f) => `./${f}`);
      writeFileSync(join(outDir, 'sw.js'), serviceWorkerSource(cacheName(entries), urls));
    },
  };
}
