import { mount } from 'svelte';
import './design/base.css';
import { BrowserStorage } from './storage/browser-storage';
import { App, setApp } from './ui/app/app.svelte';
import Shell from './ui/app/Shell.svelte';
import Catalog from './ui/catalog/Catalog.svelte';
import { commonFr } from './ui/i18n/common';
import { registerMessages, setLocale } from './ui/i18n/index.svelte';
import { MemoryStorage } from './ui/app/memory-storage';
import { registerServiceWorker } from './ui/app/offline';
import { pwaFr } from './ui/app/pwa-messages';
import { SyncState, setSync } from './ui/app/sync.svelte';
import { syncFr } from './ui/app/sync-messages';
import { startPwa } from './ui/app/pwa.svelte';
import { installFeedback } from './ui/feedback';

registerMessages('fr', commonFr);
registerMessages('fr', pwaFr);
registerMessages('fr', syncFr);

async function start(): Promise<void> {
  const target = document.getElementById('app')!;
  // The component catalogue is a developer page (#/catalog).
  if (location.hash.startsWith('#/catalog')) {
    mount(Catalog, { target });
    return;
  }
  // Test hooks (built in only when VITE_TEST_HOOKS=1): fixed seed, fixed day, in-memory storage, pseudo-locale.
  // Only a seeded page may use memory: without a seed the data is the user's own and must survive a reload.
  const hooks =
    import.meta.env.VITE_TEST_HOOKS === '1' ? new URLSearchParams(location.search) : undefined;
  if (hooks?.get('lang')) setLocale(hooks.get('lang')!);
  const inMemory = !!hooks?.get('seed') && hooks.get('storage') !== 'local';
  const app = new App({
    storage: inMemory ? new MemoryStorage() : new BrowserStorage(),
    seed: hooks?.get('seed') ?? undefined,
    today: hooks?.get('today') ?? undefined,
  });
  setApp(app);
  await app.init();
  // The online copy is reached only once the user switched the sync on. The tests never leave the device.
  const sync = new SyncState(app, async () =>
    import.meta.env.VITE_TEST_HOOKS === '1'
      ? (await import('./sync/fake-cloud')).createFakeCloud()
      : (await import('./sync/firebase')).createFirebaseCloud(),
  );
  setSync(sync);
  await sync.start();
  installFeedback();
  mount(Shell, { target });
}
void start();
startPwa();
registerServiceWorker();
