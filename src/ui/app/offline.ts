/** Whether the service worker must be registered: production builds in a browser that supports it, never in dev. */
export function shouldRegisterServiceWorker(env: { prod: boolean; supported: boolean }): boolean {
  return env.prod && env.supported;
}

/** Message that lets a waiting worker take over (same value as `SKIP_WAITING_MESSAGE` in `sw-build.ts`). */
export const SKIP_WAITING = 'SKIP_WAITING';

/** The few members of a worker that the update logic needs (a real `ServiceWorker` fits). */
export interface WorkerLike {
  state: string;
  postMessage(message: unknown): void;
  addEventListener(type: 'statechange', listener: () => void): void;
}

/** The few members of a registration that the update logic needs (a real `ServiceWorkerRegistration` fits). */
export interface RegistrationLike {
  waiting: WorkerLike | null;
  installing: WorkerLike | null;
  addEventListener(type: 'updatefound', listener: () => void): void;
}

/**
 * Calls `onWaiting` with the worker of a NEW version that is installed and waits for the user's go-ahead.
 * Nothing is reported while the page has no controller: that is the first install, which activates by itself.
 */
export function watchForWaitingWorker(
  registration: RegistrationLike,
  hasController: () => boolean,
  onWaiting: (worker: WorkerLike) => void,
): void {
  const report = (worker: WorkerLike | null) => {
    if (worker && hasController()) onWaiting(worker);
  };
  report(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') report(worker);
    });
  });
}

/** Asks a waiting worker to activate. The page reloads when the controller changes (see `reloadOnControllerChange`). */
export function activateWaitingWorker(worker: WorkerLike): void {
  worker.postMessage({ type: SKIP_WAITING });
}

/**
 * Reloads the page once when a new worker takes control, but only if the page already had a controller: the first
 * install claims the page too, and that must not reload anything. The controller is followed event by event, so a
 * page that was claimed at the first install still reloads on the next update.
 */
export function reloadOnControllerChange(
  target: {
    controller: unknown;
    addEventListener(type: 'controllerchange', listener: () => void): void;
  },
  reload: () => void,
): void {
  let hadController = target.controller !== null;
  let reloaded = false;
  target.addEventListener('controllerchange', () => {
    const replaced = hadController;
    hadController = target.controller !== null;
    if (!replaced || reloaded) return;
    reloaded = true;
    reload();
  });
}

let pendingWorker: WorkerLike | undefined;
const updateListeners = new Set<(worker: WorkerLike) => void>();

/** Calls `listener` with the waiting worker of a new version, now if there is one already, or later. Returns the unsubscribe function. */
export function subscribeToUpdates(listener: (worker: WorkerLike) => void): () => void {
  updateListeners.add(listener);
  if (pendingWorker) listener(pendingWorker);
  return () => updateListeners.delete(listener);
}

function announceUpdate(worker: WorkerLike): void {
  pendingWorker = worker;
  updateListeners.forEach((listener) => listener(worker));
}

/** Registers the offline service worker (`sw.js`, written by the build). Failures never stop the app. */
export function registerServiceWorker(): void {
  const supported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  if (!shouldRegisterServiceWorker({ prod: import.meta.env.PROD, supported })) return;
  const container = navigator.serviceWorker;
  reloadOnControllerChange(container, () => location.reload());
  const register = () => {
    container
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((registration) => {
        watchForWaitingWorker(registration, () => container.controller !== null, announceUpdate);
        // An installed app can stay open for days: look for a new version whenever it comes back to the foreground.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') registration.update().catch(() => {});
        });
      })
      .catch(() => {});
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
