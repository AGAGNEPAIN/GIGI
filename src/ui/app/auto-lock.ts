import { RELOCK_AFTER_MS } from '../../device/lock-core';
import type { App } from './app.svelte';

/**
 * Locks the app again when it comes back after being hidden for more than 30 seconds (the phone was put down, the
 * user switched app). Returns the cleanup. A short absence (a notification, a file picker) does not lock.
 * Time comes from `now` so tests can move it.
 */
export function autoLock(
  app: Pick<App, 'relock' | 'settings'>,
  doc: Document = document,
  now: () => number = () => Date.now(),
): () => void {
  let hiddenAt: number | undefined;
  const onchange = (): void => {
    if (doc.visibilityState === 'hidden') {
      hiddenAt ??= now();
      return;
    }
    const since = hiddenAt;
    hiddenAt = undefined;
    if (since !== undefined && app.settings.lock !== undefined && now() - since > RELOCK_AFTER_MS)
      app.relock();
  };
  doc.addEventListener('visibilitychange', onchange);
  return () => doc.removeEventListener('visibilitychange', onchange);
}
