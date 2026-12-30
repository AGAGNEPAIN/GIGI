import type { BudgetData, Day, Item } from '../../../engine';
import { fictionalBudget } from '../../../demo/fiction';
import { PAY_LATE_DAY, PAY_OPEN_DAY, varyingPayBudget } from '../../../demo/pay';
import { registerSeed } from '../../app/seeds';

/** Day used by the "money is missing" seed: five days after the last balance, before the pay. */
export const OVERDRAFT_TODAY = '2026-11-20';

/**
 * The fictional budget with 10 € on 15 Nov and the salary (3,000 €) on the 1st: the subscriptions of 20 Nov (25 €) do
 * not fit before the pay ("Il vous manque 15 €").
 */
export function overdraftBudget(): BudgetData {
  const base = fictionalBudget();
  return {
    ...base,
    incomes: base.incomes.map((i) =>
      i.id === 'salary'
        ? { ...i, dayOfMonth: 1, versions: [{ effectiveFrom: '2026-01-01', amount: 300000 }] }
        : i,
    ),
    checkpoints: [
      { id: 'cp-oct', date: '2026-10-15', amount: 120000 },
      { id: 'cp-nov', date: '2026-11-15', amount: 1000 },
    ],
  };
}

/** A budget with no balance yet (an import that was never given a starting balance): every screen must cope. */
registerSeed('fiction-no-balance', () => ({
  data: { ...fictionalBudget(), checkpoints: [] },
  today: '2026-11-28',
}));
registerSeed('fiction-overdraft', () => ({ data: overdraftBudget(), today: OVERDRAFT_TODAY }));

/**
 * The fictional budget whose last balance (1,200 EUR on 18 Oct) is 41 days old on 28 Nov, with the last backup 34 days
 * old (25 Oct): the home screen shows both reminder banners.
 */
export function staleBannersBudget(): BudgetData {
  return {
    ...fictionalBudget(),
    checkpoints: [{ id: 'cp-oct', date: '2026-10-18', amount: 120000 }],
  };
}

registerSeed('fiction-banners', () => ({
  data: staleBannersBudget(),
  today: '2026-11-28',
  settings: { lastBackupDay: '2026-10-25' },
}));

/** The fictional budget with savings (400 a month) and two yearly expenses: a tighter March and an October at risk. */
export function shortMonthBudget(): BudgetData {
  const base = fictionalBudget();
  const rent = base.items[0]!;
  const yearly = (id: string, label: string, start: Day, amount: number): Item => ({
    ...rent,
    id,
    label,
    periodicity: 'yearly',
    dayOfMonth: Number(start.slice(8)),
    start,
    versions: [{ effectiveFrom: start, amount }],
  });
  return {
    ...base,
    items: [
      ...base.items,
      {
        ...rent,
        id: 'savings',
        label: 'Épargne',
        category: 'Épargne',
        type: 'savings',
        dayOfMonth: 2,
        versions: [{ effectiveFrom: '2026-01-01', amount: 40000 }],
      },
      yearly('car-check', 'Révision voiture', '2027-03-15', 30000),
      yearly('property-tax', 'Taxe foncière', '2027-10-15', 120000),
    ],
  };
}

registerSeed('fiction-short-month', () => ({ data: shortMonthBudget(), today: '2026-11-28' }));

/**
 * A salary of 2,700 on the 31st with the month starting on the 31st, and 200 on 29 Nov 2026, the last day before the
 * November salary (paid on the 30th in a 30-day month).
 */
export function salaryOn31Budget(): BudgetData {
  const base = fictionalBudget();
  return {
    ...base,
    budget: { ...base.budget, periodStartDay: 31 },
    incomes: base.incomes.map((i) =>
      i.id === 'salary'
        ? { ...i, dayOfMonth: 31, versions: [{ effectiveFrom: '2026-01-01', amount: 270000 }] }
        : i,
    ),
    checkpoints: [{ id: 'cp-nov', date: '2026-11-29', amount: 20000 }],
  };
}

registerSeed('salary-on-31', () => ({ data: salaryOn31Budget(), today: '2026-11-29' }));

/** The fictional budget on 28 Nov with a reminder day of the 20th: the last balance (15 Nov) is older than the 20th. */
registerSeed('fiction-reminder', () => ({
  data: fictionalBudget(),
  today: '2026-11-28',
  settings: { reminderDay: 20 },
}));

/** The same, with a backup 34 days old on 28 Nov: the reminder and the backup banners are shown together. */
registerSeed('fiction-reminder-backup', () => ({
  data: fictionalBudget(),
  today: '2026-11-28',
  settings: { reminderDay: 20, lastBackupDay: '2026-10-25' },
}));

/** A salary without a fixed day, first when it can arrive any day, then two days late. */
registerSeed('pay-open', () => ({ data: varyingPayBudget(), today: PAY_OPEN_DAY }));
registerSeed('pay-late', () => ({ data: varyingPayBudget(), today: PAY_LATE_DAY }));
