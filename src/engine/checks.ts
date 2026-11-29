import type { Day, Month } from './dates';
import { curve, lowPoint, riskyMonths } from './projection';
import { median } from './untracked';
import type { AmountVersion, BudgetData, Item, Periodicity } from './types';

/**
 * Coherence checks shown at the end of the onboarding (and reusable anywhere). They are advice, never errors:
 * nothing here blocks the user. Pure functions of the budget data.
 */
export type CheckCode =
  | 'no-income'
  | 'no-item'
  | 'charges-exceed-income'
  | 'salary-day-outside-period'
  | 'amount-outlier'
  | 'negative-projection';

export interface Check {
  code: CheckCode;
  /** charges-exceed-income: monthly totals of a typical month. */
  income?: number;
  charges?: number;
  /** amount-outlier: the item, its category, its monthly equivalent and the median of its peers. */
  itemId?: string;
  label?: string;
  category?: string;
  amount?: number;
  peerMedian?: number;
  /** salary-day-outside-period: the salary day and the day the budget month starts. */
  salaryDay?: number;
  periodStartDay?: number;
  /** negative-projection: first month below the safety threshold, its lowest day and balance, number of months. */
  month?: Month;
  date?: Day;
  balance?: number;
  months?: number;
}

/** An amount this many times the median of its category peers is flagged as an outlier. */
export const OUTLIER_FACTOR = 10;
/** Months looked at for the projection check. */
export const PROJECTION_MONTHS = 12;

/** The amount currently in force: the latest version. */
export function currentAmount(versions: AmountVersion[]): number {
  let best: AmountVersion | undefined;
  for (const v of versions) if (!best || v.effectiveFrom >= best.effectiveFrom) best = v;
  return best?.amount ?? 0;
}

/** An amount of a given periodicity expressed per month (rounded). One-off amounts are not part of a typical month. */
export function monthlyEquivalent(amount: number, periodicity: Periodicity, n?: number): number {
  switch (periodicity) {
    case 'monthly':
      return amount;
    case 'quarterly':
      return Math.round(amount / 3);
    case 'yearly':
      return Math.round(amount / 12);
    case 'every-n-months':
      return n && n >= 1 ? Math.round(amount / n) : 0;
    default:
      return 0;
  }
}

const isTypical = (i: Item) => (i.type === 'recurring' || i.type === 'variable') && !i.spread;

/** Items that make up a typical month, with their monthly equivalent. */
export function typicalCharges(d: BudgetData): { item: Item; monthly: number }[] {
  return d.items.filter(isTypical).map((item) => ({
    item,
    monthly: monthlyEquivalent(currentAmount(item.versions), item.periodicity, item.n),
  }));
}

/** Monthly income of a typical month (one-off incomes excluded). */
export function typicalIncome(d: BudgetData): number {
  return d.incomes
    .filter((r) => r.type !== 'one-off')
    .reduce((sum, r) => sum + monthlyEquivalent(currentAmount(r.versions), r.periodicity, r.n), 0);
}

/** Total of the fixed charges (recurring items, not variable envelopes) per month. */
export function fixedChargesPerMonth(d: BudgetData): number {
  return typicalCharges(d)
    .filter((c) => c.item.type === 'recurring')
    .reduce((s, c) => s + c.monthly, 0);
}

export function checkBudget(d: BudgetData): Check[] {
  const out: Check[] = [];
  if (d.incomes.length === 0) out.push({ code: 'no-income' });
  if (d.items.length === 0) out.push({ code: 'no-item' });

  const income = typicalIncome(d);
  const charges = typicalCharges(d).reduce((s, c) => s + c.monthly, 0);
  if (income > 0 && charges > income) out.push({ code: 'charges-exceed-income', income, charges });

  const p = d.budget.periodStartDay;
  const base = d.incomes.find((r) => r.type === 'base' && r.dayOfMonth !== undefined);
  if (p > 1 && base && base.dayOfMonth !== p)
    out.push({ code: 'salary-day-outside-period', salaryDay: base.dayOfMonth, periodStartDay: p });

  // An amount far above its category peers (an annual amount typed in a monthly item).
  const byCategory = new Map<string, { item: Item; monthly: number }[]>();
  for (const c of typicalCharges(d)) {
    const list = byCategory.get(c.item.category) ?? [];
    list.push(c);
    byCategory.set(c.item.category, list);
  }
  for (const [category, list] of byCategory) {
    if (list.length < 2) continue;
    for (const c of list) {
      const peers = median(list.filter((x) => x !== c).map((x) => x.monthly));
      if (peers > 0 && c.monthly >= OUTLIER_FACTOR * peers)
        out.push({
          code: 'amount-outlier',
          itemId: c.item.id,
          label: c.item.label,
          category,
          amount: c.monthly,
          peerMedian: peers,
        });
    }
  }

  // Projected balance below the safety threshold in the coming months: a useful result.
  if (d.checkpoints.length > 0) {
    const points = curve(d, PROJECTION_MONTHS);
    if (points.length > 0) {
      const risky = riskyMonths(points, d.budget.minBalance, d.budget.periodStartDay);
      const first = risky[0];
      if (first) {
        const low = lowPoint(points);
        out.push({
          code: 'negative-projection',
          month: first.month,
          date: first.lowPoint.date,
          balance: first.lowPoint.balance,
          months: risky.length,
          amount: low.balance,
        });
      }
    }
  }
  return out;
}
