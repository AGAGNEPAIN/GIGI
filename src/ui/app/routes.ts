import type { Component } from 'svelte';
import Placeholder from './Placeholder.svelte';
import { registerParamsResolver } from './router.svelte';
import { FLOW_MAP } from './flow-map';
import { accountRoutes } from '../screens/account';
import { lockRoutes } from '../screens/lock';
import { onboardingRoutes } from '../screens/onboarding';
import { transferSettingsRoutes } from '../screens/transfer-settings';
import { homeCheckpointSimulateRoutes } from '../screens/home-checkpoint-simulate';
import { itemsTableClosingRoutes } from '../screens/items-table-closing';

/** A screen and where it lives. `path` has no query (the query selects a state of the screen). */
export interface RouteDef {
  path: string;
  /** The `data-screen` name, as used in flow-map.ts. */
  screen: string;
  component: Component;
}

/** Every route, in one list. Each screen group exports its own list from its folder. */
const groups: RouteDef[] = [
  ...accountRoutes,
  ...onboardingRoutes,
  ...lockRoutes,
  ...transferSettingsRoutes,
  ...homeCheckpointSimulateRoutes,
  ...itemsTableClosingRoutes,
];

/** Flow-map paths with no real route yet show a placeholder, so the whole map is always navigable. */
const known = new Set(groups.map((r) => r.path));
const placeholders: RouteDef[] = [];
for (const entry of Object.values(FLOW_MAP)) {
  const path = entry.path.split('?')[0]!;
  // A concrete path that an existing pattern already serves (e.g. /items/rent for /items/:id) needs no placeholder:
  // an exact placeholder would win over the pattern.
  const servedByPattern = groups.some((r) => matchesPattern(r.path, path));
  if (!known.has(path) && !servedByPattern) {
    known.add(path);
    placeholders.push({ path, screen: entry.screen, component: Placeholder });
  }
}

export const ROUTES: RouteDef[] = [...groups, ...placeholders];

export function findRoute(path: string): RouteDef | undefined {
  return ROUTES.find((r) => r.path === path) ?? ROUTES.find((r) => matchesPattern(r.path, path));
}

/** Supports "/items/:id" style patterns. */
function matchesPattern(pattern: string, path: string): boolean {
  if (!pattern.includes(':')) return false;
  const a = pattern.split('/');
  const b = path.split('/');
  return a.length === b.length && a.every((seg, i) => seg.startsWith(':') || seg === b[i]);
}

/** Values of ":name" segments for a matched pattern. */
export function routeParams(pattern: string, path: string): Record<string, string> {
  const out: Record<string, string> = {};
  const a = pattern.split('/');
  const b = path.split('/');
  a.forEach((seg, i) => {
    if (seg.startsWith(':')) out[seg.slice(1)] = decodeURIComponent(b[i] ?? '');
  });
  return out;
}

registerParamsResolver((path) => {
  const route = findRoute(path);
  return route ? routeParams(route.path, path) : {};
});
