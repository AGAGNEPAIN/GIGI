/** Well-known paths shared by several screen groups. Each group owns its own sub-paths. */
export const PATHS = {
  home: '/home',
  table: '/table',
  simulate: '/simulate',
  settings: '/settings',
  welcome: '/start',
} as const;

export type TabId = 'home' | 'table' | 'simulate' | 'settings';
export const TAB_PATHS: Record<TabId, string> = {
  home: PATHS.home,
  table: PATHS.table,
  simulate: PATHS.simulate,
  settings: PATHS.settings,
};

/** Splits "/simulate?amount=100" into a path and its query parameters. */
export function parseLocation(hash: string): { path: string; query: Record<string, string> } {
  const raw = hash.replace(/^#/, '') || '/';
  const [path = '/', search = ''] = raw.split('?');
  const query: Record<string, string> = {};
  new URLSearchParams(search).forEach((v, k) => (query[k] = v));
  return { path: path || '/', query };
}
