import {
  amountAt,
  applyScenario,
  compareScenarios,
  curve,
  periodEnd,
  periodOf,
  type BudgetData,
  type Day,
  type Item,
  type Periodicity,
  type Scenario,
} from '../../../../engine';

/** Id of the reference budget in the scenario comparison: reserved, no stored scenario may use it. */
export const CURRENT_ID = 'current';
import { uniqueId } from '../ids';

export type ScenarioChange = Scenario['changes'][number];

// ---------------------------------------------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------------------------------------------

export interface ScenarioCard {
  /** "current" for the reference budget, else the scenario id. */
  id: string;
  /** Undefined for the current budget (its name is a message). */
  name?: string;
  scenario?: Scenario;
  /** Lowest projected balance over the horizon; undefined when no balance has been entered yet. */
  lowPoint?: number;
}

/** The reference budget first, then each scenario, each with the low point of its projection (engine `compareScenarios`). */
export function scenarioCards(
  data: BudgetData,
  scenarios: Scenario[],
  months = 12,
): ScenarioCard[] {
  const reference: Scenario = { id: 'current', name: '', remove: [], changes: [] };
  const [current, ...others] = compareScenarios(data, [reference, ...scenarios], months);
  return [
    { id: 'current', lowPoint: current?.lowPoint?.balance },
    ...others.map((c, i) => ({
      id: c.id,
      name: c.name,
      scenario: scenarios[i],
      lowPoint: c.lowPoint?.balance,
    })),
  ];
}

/** What a scenario does, for its description line ("Sans Assurance auto, Carburant" / "Loyer à 950 € dès le 1er mars"). */
export type ScenarioPart =
  | { kind: 'remove'; names: string[] }
  | { kind: 'change'; label: string; amount?: number; from?: Day };

export function scenarioParts(s: Scenario, items: Item[]): ScenarioPart[] {
  const label = new Map(items.map((p) => [p.id, p.label]));
  const parts: ScenarioPart[] = [];
  const removed = s.remove.flatMap((id) => (label.has(id) ? [label.get(id)!] : []));
  if (removed.length > 0) parts.push({ kind: 'remove', names: removed });
  for (const c of s.changes) {
    const name = label.get(c.itemId);
    if (name === undefined) continue;
    parts.push({ kind: 'change', label: name, amount: c.amount, from: c.effectiveFrom });
  }
  return parts;
}

export interface CompareCurves {
  base: number[];
  variant: number[];
}

/**
 * Balance curves of the current budget and of a scenario over the same dates (for the comparison chart): the
 * first day, then the balance at the end of each budget period, which keeps the picture readable (the daily curve is
 * jagged with every payment). Low points are not read from here: they come from the engine on the daily curve.
 */
export function compareCurves(data: BudgetData, s: Scenario, months = 12): CompareCurves {
  const start = data.budget.periodStartDay;
  const sample = (days: { date: Day; balance: number }[]) =>
    days
      .filter((p, i) => i === 0 || p.date === periodEnd(periodOf(p.date, start), start))
      .map((p) => p.balance);
  return {
    base: sample(curve(data, months)),
    variant: sample(curve(applyScenario(data, s), months)),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Form
// ---------------------------------------------------------------------------------------------------------------

export interface ScenarioFormValues {
  name: string;
  remove: string[];
  changes: ScenarioChange[];
}

/**
 * Starting values of the form. A new scenario can be pre-filled from the address (`?name=...&remove=car,fuel`),
 * which is how a link or a test opens the form already filled in.
 */
export function scenarioFormValues(
  existing: Scenario | undefined,
  query: Record<string, string> = {},
): ScenarioFormValues {
  if (existing)
    return {
      name: existing.name,
      remove: [...existing.remove],
      changes: existing.changes.map((c) => ({ ...c })),
    };
  return {
    name: query.name ?? '',
    remove: (query.remove ?? '').split(',').filter((id) => id !== ''),
    changes: [],
  };
}

/** Ticks or unticks "remove this item". A removed item loses its change (it is gone anyway). */
export function toggleRemove(
  f: ScenarioFormValues,
  itemId: string,
  on: boolean,
): ScenarioFormValues {
  return on
    ? {
        ...f,
        remove: [...new Set([...f.remove, itemId])],
        changes: f.changes.filter((c) => c.itemId !== itemId),
      }
    : { ...f, remove: f.remove.filter((id) => id !== itemId) };
}

/** Adds a change, replacing an earlier change of the same item. A change on a removed item un-removes it. */
export function setChange(f: ScenarioFormValues, change: ScenarioChange): ScenarioFormValues {
  return {
    ...f,
    remove: f.remove.filter((id) => id !== change.itemId),
    changes: [...f.changes.filter((c) => c.itemId !== change.itemId), change],
  };
}

export function removeChange(f: ScenarioFormValues, itemId: string): ScenarioFormValues {
  return { ...f, changes: f.changes.filter((c) => c.itemId !== itemId) };
}

export type ScenarioError = 'name' | 'empty';

export function validateScenarioForm(f: ScenarioFormValues): ScenarioError[] {
  const errors: ScenarioError[] = [];
  if (f.name.trim() === '') errors.push('name');
  if (f.remove.length + f.changes.length === 0) errors.push('empty');
  return errors;
}

/** The scenario to store. Ids of items deleted since are dropped. */
export function buildScenario(
  f: ScenarioFormValues,
  existing: Scenario | undefined,
  itemIds: string[],
  takenIds: string[],
): Scenario {
  const known = new Set(itemIds);
  return {
    id: existing?.id ?? uniqueId(f.name, [...takenIds, CURRENT_ID], 'scenario'),
    name: f.name.trim(),
    remove: f.remove.filter((id) => known.has(id)),
    changes: f.changes.filter((c) => known.has(c.itemId)),
  };
}

/** Low point of the scenario being edited, over the horizon (undefined without a balance entered). */
export function formLowPoint(
  data: BudgetData,
  f: ScenarioFormValues,
  months = 12,
): number | undefined {
  const draft: Scenario = { id: 'draft', name: f.name, remove: f.remove, changes: f.changes };
  return compareScenarios(data, [draft], months)[0]?.lowPoint?.balance;
}

/** Amount of an item in force today (what a change starts from). */
export function currentAmount(item: Item, today: Day): number {
  return amountAt(item.versions, today > item.start ? today : item.start);
}

/** Message key suffix for the periodicity of an item ("par mois", "par an"). */
export function periodKey(p: Periodicity): 'monthly' | 'quarterly' | 'yearly' | 'every' | 'once' {
  switch (p) {
    case 'monthly':
      return 'monthly';
    case 'quarterly':
      return 'quarterly';
    case 'yearly':
      return 'yearly';
    case 'every-n-months':
      return 'every';
    case 'one-off':
      return 'once';
  }
}
