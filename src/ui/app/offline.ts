/** Whether the service worker must be registered: production builds in a browser that supports it, never in dev. */
export function shouldRegisterServiceWorker(env: { prod: boolean; supported: boolean }): boolean {
  return env.prod && env.supported;
}

/** Registers the offline service worker (`sw.js`, written by the build). Failures never stop the app. */
export function registerServiceWorker(): void {
  const supported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  if (!shouldRegisterServiceWorker({ prod: import.meta.env.PROD, supported })) return;
  const register = () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
