import type { RouteDef } from '../../app/routes';
import { FLOW_MAP } from '../../app/flow-map';
import { registerMessages } from '../../i18n/index.svelte';
import { registerSeed } from '../../app/seeds';
import { fictionalBudget } from '../../../demo/fiction';
import { closeMonth, type BudgetData } from '../../../engine';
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

/**
 * The fiction data set with a living envelope of 1 500 EUR a month, more than what was spent in October (528 EUR since
 * the balance of 15 Oct): closing October freezes "528 EUR spent on 774,15 EUR". With `fiction-envelope-over` (400 EUR)
 * the same 528 EUR is over the envelope.
 */
registerSeed('fiction-closing-envelope', () => ({
  data: { ...fictionalBudget(), budget: { ...fictionalBudget().budget, untrackedMonthly: 150000 } },
  today: '2026-11-28',
}));

/**
 * The fiction data set seen from February 2027, with October, November, December 2026 and January 2027 closed
 * (real groceries amounts, so the frozen figures differ from the plan): closed months across a year boundary.
 */
registerSeed('table-closed-years', () => {
  let data: BudgetData = fictionalBudget();
  const groceries = { '2026-10': 26800, '2026-11': 24100, '2026-12': 31900, '2027-01': 27250 };
  data = {
    ...data,
    actuals: Object.entries(groceries).map(([month, amount]) => ({
      itemId: 'groceries',
      month,
      amount,
    })),
  };
  for (const month of Object.keys(groceries)) data = closeMonth(data, month);
  return { data, today: '2027-02-10' };
});

/**
 * The fiction data set with the rent as the "Modifier un poste" mockup shows it: shared 50 % with someone, started in
 * January 2024 at 760 and raised to 800 in January 2026 (so the amount history has two rows).
 */
registerSeed('items-form', () => {
  const data = fictionalBudget();
  return {
    data: {
      ...data,
      items: data.items.map((i) =>
        i.id === 'rent'
          ? {
              ...i,
              start: '2024-01-01',
              versions: [
                { effectiveFrom: '2024-01-01', amount: 76000 },
                { effectiveFrom: '2026-01-01', amount: 80000 },
              ],
              sharing: { person: 'Léa', rateBp: 5000, start: '2024-01-01' },
            }
          : i,
      ),
    },
    today: '2026-11-28',
  };
});

/** Long labels and large amounts: how the monthly table copes when the text does not fit its columns. */
registerSeed('table-long', () => {
  const data = fictionalBudget();
  const long: Record<string, string> = {
    rent: 'Loyer de l’appartement et charges de copropriété',
  };
  return {
    data: {
      ...data,
      items: data.items.map((i, n) => ({
        ...i,
        label: long[i.id] ?? (n % 2 ? `${i.label} (contrat famille)` : i.label),
        versions: i.versions.map((v) => ({ ...v, amount: v.amount * (n % 3 === 0 ? 37 : 1) })),
      })),
    },
    today: '2026-11-28',
  };
});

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
