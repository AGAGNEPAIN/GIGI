import { parseLocation } from './paths';

/** Hash router: "#/home", "#/simulate?amount=60000". The current location is reactive. */
let current = $state(parseLocation(typeof location === 'undefined' ? '' : location.hash));

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    current = parseLocation(location.hash);
  });
}

let resolveParams: (path: string) => Record<string, string> = () => ({});
/** Registered by routes.ts: how to read ":name" segments from the current path. */
export function registerParamsResolver(fn: (path: string) => Record<string, string>): void {
  resolveParams = fn;
}

export const router = {
  /** Values of ":name" segments of the current route (e.g. { id: 'rent' } for "/items/:id"). */
  get params(): Record<string, string> {
    return resolveParams(current.path);
  },
  get path(): string {
    return current.path;
  },
  get query(): Record<string, string> {
    return current.query;
  },
  /** Goes to a path (adds a history entry, so the system back button works). */
  go(target: string): void {
    location.hash = target;
  },
  /** Goes to a path without keeping the current one in the history. */
  replace(target: string): void {
    location.replace(`${location.pathname}${location.search}#${target}`);
  },
  back(): void {
    history.back();
  },
};
