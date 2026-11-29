import {
  EUR,
  expectedBalance,
  type BudgetData,
  type Checkpoint,
  type Income,
  type Item,
} from '../../../src/engine';

/** Euros to minor units (integers). Test helper only. */
export const cents = (euros: number): number => euros * 100;

export function item(
  id: string,
  label: string,
  type: Item['type'],
  amount: number,
  extra: Partial<Item> = {},
): Item {
  return {
    id,
    label,
    category: 'misc',
    type,
    periodicity: type === 'one-off' ? 'one-off' : 'monthly',
    start: '2026-01-01',
    versions: [{ effectiveFrom: '2026-01-01', amount }],
    ...extra,
  };
}

export function income(
  id: string,
  amount: number,
  dayOfMonth: number,
  extra: Partial<Income> = {},
): Income {
  return {
    id,
    label: id,
    type: 'base',
    periodicity: 'monthly',
    dayOfMonth,
    start: '2026-01-01',
    versions: [{ effectiveFrom: '2026-01-01', amount }],
    ...extra,
  };
}

export function empty(extra: Partial<BudgetData> = {}): BudgetData {
  return {
    budget: {
      currency: { ...EUR },
      startMonth: '2026-01',
      periodStartDay: 1,
      minBalance: 0,
      overdraft: 0,
      provisionEnabled: true,
    },
    items: [],
    incomes: [],
    checkpoints: [],
    closedMonths: [],
    events: [],
    actuals: [],
    scenarios: [],
    ...extra,
  };
}

export function cp(id: string, date: string, amount: number): Checkpoint {
  return { id, date, amount };
}

/** Fictional data set from brief §6 (no checkpoints). */
export function datasetABase(): BudgetData {
  return empty({
    incomes: [income('salary', cents(2400), 28)],
    items: [
      item('rent', 'Rent or mortgage', 'recurring', cents(800), { dayOfMonth: 5 }),
      item('power', 'Electricity', 'recurring', cents(90), { dayOfMonth: 10 }),
      item('internet', 'Internet', 'recurring', cents(30), { dayOfMonth: 12 }),
      item('car', 'Car insurance', 'recurring', cents(40), { dayOfMonth: 15 }),
      item('subs', 'Subscriptions', 'recurring', cents(25), { dayOfMonth: 20 }),
      item('groceries', 'Groceries', 'variable', cents(250)),
      item('fuel', 'Fuel', 'variable', cents(60)),
    ],
  });
}

/**
 * Full data set A: balance of `novBalance` on 15 Nov 2026 and an earlier checkpoint (15 Oct)
 * tuned so that the untracked rate is exactly 33 per day (3,300 minor units).
 */
export function datasetA(novBalance = cents(1200)): BudgetData {
  const base = datasetABase();
  const base0 = expectedBalance(base, '2026-10-15', 0, '2026-11-15');
  const b1 = novBalance + 3300 * 31 - base0;
  return { ...base, checkpoints: [cp('p1', '2026-10-15', b1), cp('p2', '2026-11-15', novBalance)] };
}

/** Data set A with a single checkpoint: no provision can be estimated. */
export function datasetANoProvision(): BudgetData {
  return { ...datasetABase(), checkpoints: [cp('p2', '2026-11-15', cents(1200))] };
}

/** Checkpoints built from constant rates (minor units per day) between points, with no items or incomes. */
export function checkpointsFromRates(
  dates: string[],
  b0: number,
  rates: number[],
  days: number[],
): Checkpoint[] {
  const out = [cp('c0', dates[0]!, b0)];
  let b = b0;
  for (let i = 1; i < dates.length; i++) {
    b -= rates[i - 1]! * days[i - 1]!;
    out.push(cp(`c${i}`, dates[i]!, b));
  }
  return out;
}
