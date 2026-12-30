/** Well-known paths shared by several screen groups. Each group owns its own sub-paths. */
export const PATHS = {
  home: '/home',
  table: '/table',
  simulate: '/simulate',
  settings: '/settings',
  /** First screen without a budget: sign in, or go on without an account. */
  signIn: '/signin',
  welcome: '/start',
  privacy: '/privacy',
} as const;

export type TabId = 'home' | 'table' | 'simulate' | 'settings';
export const TAB_PATHS: Record<TabId, string> = {
  home: PATHS.home,
  table: PATHS.table,
  simulate: PATHS.simulate,
  settings: PATHS.settings,
};

/**
 * The tab bar of the screens that show it, by `data-screen` name, as in the mockups: sub-screens highlight the tab
 * they belong to (the incomes list under "Tableau"). When a screen is listed here,
 * ScreenFrame uses this table instead of the `tab` it is given.
 */
export const SCREEN_TABS: Record<string, TabId> = {
  Home: 'home',
  Today: 'home',
  Curve: 'home',
  Table: 'table',
  Incomes: 'table',
  Simulate: 'simulate',
  SimulateSpread: 'simulate',
  Settings: 'settings',
  Categories: 'settings',
};

/** Splits "/simulate?amount=100" into a path and its query parameters. */
export function parseLocation(hash: string): { path: string; query: Record<string, string> } {
  const raw = hash.replace(/^#/, '') || '/';
  const [path = '/', search = ''] = raw.split('?');
  const query: Record<string, string> = {};
  new URLSearchParams(search).forEach((v, k) => (query[k] = v));
  return { path: path || '/', query };
}
