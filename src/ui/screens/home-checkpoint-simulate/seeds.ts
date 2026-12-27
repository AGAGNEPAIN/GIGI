import { expectedBalance, type BudgetData } from '../../../engine';
import { fictionalBudget, fictionalBudgetWithoutProvision } from '../../../demo/fiction';
import { registerSeed } from '../../app/seeds';

/** Day used by the overdraft seed: five days after the last balance, before the end of the month. */
export const OVERDRAFT_TODAY = '2026-11-20';

/**
 * The fictional budget with a low balance (100 € on 15 Nov) and the salary (3,000 €) on the 1st, so the
 * projected balance at the end of the month is below zero ("Découvert prévu avant le salaire du 1er déc.") and
 * only November is at risk. The earlier balance is tuned like in the fiction data, so the untracked-spending rate
 * stays 33 € per day. Nothing here is a result: the screens compute every figure with the engine.
 */
export function overdraftBudget(): BudgetData {
  const base = fictionalBudget();
  const incomes = base.incomes.map((i) =>
    i.id === 'salary'
      ? { ...i, dayOfMonth: 1, versions: [{ effectiveFrom: '2026-01-01', amount: 300000 }] }
      : i,
  );
  const bare: BudgetData = { ...base, incomes, checkpoints: [] };
  const lowBalance = 10000;
  const base0 = expectedBalance(bare, '2026-10-15', 0, '2026-11-15');
  const earlier = lowBalance + 3300 * 31 - base0;
  return {
    ...bare,
    checkpoints: [
      { id: 'cp-oct', date: '2026-10-15', amount: earlier },
      { id: 'cp-nov', date: '2026-11-15', amount: lowBalance },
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
 * old (25 Oct): the home screen shows both reminder banners while still being in November. The earlier balance is
 * tuned so the untracked-spending rate stays 33 EUR per day.
 */
export function staleBannersBudget(): BudgetData {
  const base = fictionalBudget();
  const bare: BudgetData = { ...base, checkpoints: [] };
  const base0 = expectedBalance(bare, '2026-09-18', 0, '2026-10-18');
  const earlier = 120000 + 3300 * 30 - base0;
  return {
    ...bare,
    checkpoints: [
      { id: 'cp-sep', date: '2026-09-18', amount: earlier },
      { id: 'cp-oct', date: '2026-10-18', amount: 120000 },
    ],
  };
}

registerSeed('fiction-banners', () => ({
  data: staleBannersBudget(),
  today: '2026-11-28',
  settings: { lastBackupDay: '2026-10-25' },
}));

/** The fictional budget with a salary of 2,150 from December on: a little less is left each month, then overdrafts. */
export function fallingBudget(): BudgetData {
  const base = fictionalBudget();
  return {
    ...base,
    incomes: base.incomes.map((i) =>
      i.id === 'salary'
        ? { ...i, versions: [...i.versions, { effectiveFrom: '2026-12-01', amount: 215000 }] }
        : i,
    ),
  };
}

registerSeed('fiction-falling', () => ({ data: fallingBudget(), today: '2026-11-28' }));

/**
 * A salary of 2,700 on the 31st with the month starting on the 31st, and 200 on 29 Nov 2026, the last day before the
 * November salary (paid on the 30th in a 30-day month). The balance at the end of the budget period is the one just
 * before the salary: 200, not 2,900.
 */
export function salaryOn31Budget(): BudgetData {
  const base = fictionalBudgetWithoutProvision();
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
