import type { Month } from './dates';
import { livingNow, monthsAhead, shortages } from './living';
import { latestCheckpoint } from './projection';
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
  | 'month-short';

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
  /** month-short: the money missing in the first month at risk (no `month`: before the next pay), and how many there are. */
  month?: Month;
  missing?: number;
  months?: number;
}

/** An amount this many times the median of its category peers is flagged as an outlier. */
export const OUTLIER_FACTOR = 10;

export function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const t = [...xs].sort((a, b) => a - b);
  const m = Math.floor(t.length / 2);
  return t.length % 2 ? t[m]! : (t[m - 1]! + t[m]!) / 2;
}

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

const isTypical = (i: Item) => i.type === 'recurring' && !i.spread;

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

/** Total of the fixed charges per month. */
export function fixedChargesPerMonth(d: BudgetData): number {
  return typicalCharges(d).reduce((s, c) => s + c.monthly, 0);
}

export function checkBudget(d: BudgetData): Check[] {
  const out: Check[] = [];
  if (d.incomes.length === 0) out.push({ code: 'no-income' });
  if (d.items.length === 0) out.push({ code: 'no-item' });

  const income = typicalIncome(d);
  const charges = fixedChargesPerMonth(d);
  if (income > 0 && charges > income) out.push({ code: 'charges-exceed-income', income, charges });

  const p = d.budget.periodStartDay;
  const base = d.incomes.find((r) => r.type === 'base' && r.dayOfMonth !== undefined);
  if (p > 1 && base && base.earliestDay === undefined && base.dayOfMonth !== p)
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

  // A month whose income does not cover the charges and the savings: a useful result.
  const start = latestCheckpoint(d);
  const now = start && livingNow(d, start.date);
  if (now) {
    const short = shortages(now, monthsAhead(d, now));
    if (short[0]) out.push({ code: 'month-short', ...short[0], months: short.length });
  }
  return out;
}
