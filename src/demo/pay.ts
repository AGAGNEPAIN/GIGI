import type { BudgetData, Item } from '../engine';
import { fictionalBudget } from './fiction';

/**
 * The fictional budget with a salary that arrives between the 27th and the 31st, and the rent, the power and 200 of
 * savings paid with it. The month starts on the 29th, inside that range; 340 on 27 Dec 2026. Tests and demos only.
 */
export function varyingPayBudget(): BudgetData {
  const base = fictionalBudget();
  const savings: Item = {
    ...base.items[0]!,
    id: 'savings',
    label: 'Épargne',
    category: 'Épargne',
    type: 'savings',
    versions: [{ effectiveFrom: '2026-01-01', amount: 20000 }],
  };
  return {
    ...base,
    budget: { ...base.budget, periodStartDay: 29 },
    incomes: base.incomes.map((i) => ({ ...i, earliestDay: 27, dayOfMonth: 31 })),
    items: [...base.items, savings].map((i) =>
      ['rent', 'power', 'savings'].includes(i.id) ? { ...i, payWith: 'salary' } : i,
    ),
    checkpoints: [{ id: 'cp-dec', date: '2026-12-27', amount: 34000 }],
  };
}

/** The day after that balance: the salary can arrive any day. */
export const PAY_OPEN_DAY = '2026-12-28';
/** Two days after its latest date. */
export const PAY_LATE_DAY = '2027-01-02';
