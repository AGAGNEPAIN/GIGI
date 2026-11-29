import type { RouteDef } from '../../app/routes';
import { FLOW_MAP } from '../../app/flow-map';
import { registerMessages } from '../../i18n/index.svelte';
import { registerSeed } from '../../app/seeds';
import { fictionalBudget } from '../../../demo/fiction';
import { closeMonth } from '../../../engine';
import Closing from './Closing.svelte';
import ClosingDone from './ClosingDone.svelte';
import ItemForm from './ItemFormPage.svelte';
import NewItem from './NewItem.svelte';
import Table from './Table.svelte';
import { itemsTableClosingFr } from './messages';

registerMessages('fr', itemsTableClosingFr);

/** The fiction data set with October 2026 already closed (the "month closed" confirmation screen). */
registerSeed('fiction-closed', () => ({
  data: closeMonth(fictionalBudget(), '2026-10'),
  today: '2026-11-28',
}));

const patterns: RouteDef[] = [
  { path: '/table', screen: 'Table', component: Table },
  { path: '/items/new', screen: 'NewItem', component: NewItem },
  { path: '/items/new/recurring', screen: 'ItemForm', component: ItemForm },
  { path: '/items/new/one-off', screen: 'ItemForm', component: ItemForm },
  { path: '/items/new/variable', screen: 'ItemForm', component: ItemForm },
  { path: '/items/new/savings', screen: 'ItemForm', component: ItemForm },
  { path: '/items/:id', screen: 'ItemForm', component: ItemForm },
  { path: '/closing/:month', screen: 'Closing', component: Closing },
  { path: '/closing/:month/done', screen: 'ClosingDone', component: ClosingDone },
];

const matches = (pattern: string, path: string): boolean => {
  const a = pattern.split('/');
  const b = path.split('/');
  return a.length === b.length && a.every((seg, i) => seg.startsWith(':') || seg === b[i]);
};

/**
 * The flow map opens screens on concrete paths ("/items/rent"). The app's route table registers a placeholder for
 * every flow-map path it does not know, and an exact match wins over a ":id" pattern, so the concrete paths of the
 * screens of this group are registered here too (their components read the path themselves, not `router.params`).
 */
const OWNED = [
  'ViveTableau',
  'ViveNouveauPoste',
  'ViveFichePoste',
  'ViveFichePonctuel',
  'ViveFicheVariable',
  'ViveFicheEpargne',
  'ViveCloture',
  'ViveClotureConfirmee',
];
const concrete: RouteDef[] = [];
for (const id of OWNED) {
  const path = FLOW_MAP[id]?.path.split('?')[0];
  if (!path || patterns.some((r) => r.path === path) || concrete.some((r) => r.path === path))
    continue;
  const pattern = patterns.find((r) => matches(r.path, path));
  if (pattern) concrete.push({ ...pattern, path });
}

/** Routes of this screen group. */
export const itemsTableClosingRoutes: RouteDef[] = [...patterns, ...concrete];
