import { EUR, expectedBalance, type BudgetData, type Income, type Item } from '../engine';

/**
 * The fictional data set of brief section 6 (salary 2,400 on the 28th, rent 800 on the 5th, ...), used by tests and
 * demos only. Every amount is made up; nothing here ships as a default for real users.
 */
const item = (
  id: string,
  label: string,
  category: string,
  type: Item['type'],
  euros: number,
  dayOfMonth?: number,
): Item => ({
  id,
  label,
  category,
  type,
  periodicity: 'monthly',
  dayOfMonth,
  start: '2026-01-01',
  versions: [{ effectiveFrom: '2026-01-01', amount: euros * 100 }],
});

export function fictionalBudget(): BudgetData {
  const salary: Income = {
    id: 'salary',
    label: 'Salaire',
    type: 'base',
    periodicity: 'monthly',
    dayOfMonth: 28,
    start: '2026-01-01',
    versions: [{ effectiveFrom: '2026-01-01', amount: 240000 }],
  };
  const base: BudgetData = {
    budget: {
      currency: EUR,
      startMonth: '2026-01',
      periodStartDay: 1,
      minBalance: 0,
      overdraft: 0,
      provisionEnabled: true,
    },
    incomes: [salary],
    items: [
      item('rent', 'Loyer ou crédit', 'Logement', 'recurring', 800, 5),
      item('power', 'Électricité', 'Énergie', 'recurring', 90, 10),
      item('internet', 'Internet', 'Télécom', 'recurring', 30, 12),
      item('car', 'Assurance auto', 'Assurances', 'recurring', 40, 15),
      item('subs', 'Abonnements', 'Abonnements', 'recurring', 25, 20),
      item('groceries', 'Courses', 'Courses', 'variable', 250),
      item('fuel', 'Carburant', 'Transport', 'variable', 60),
    ],
    checkpoints: [],
    closedMonths: [],
    events: [],
    actuals: [],
    scenarios: [],
  };
  // 1,200 on 15 Nov 2026 and an earlier checkpoint tuned so the untracked rate is exactly 33 per day.
  const base0 = expectedBalance(base, '2026-10-15', 0, '2026-11-15');
  const earlier = 120000 + 3300 * 31 - base0;
  return {
    ...base,
    checkpoints: [
      { id: 'cp-oct', date: '2026-10-15', amount: earlier },
      { id: 'cp-nov', date: '2026-11-15', amount: 120000 },
    ],
  };
}

/** Same budget with a single checkpoint: no untracked-spending provision can be estimated yet. */
export function fictionalBudgetWithoutProvision(): BudgetData {
  const d = fictionalBudget();
  return { ...d, checkpoints: [d.checkpoints[1]!] };
}

/** Fictional day used as "today" in tests and demos. */
export const FICTIONAL_TODAY = '2026-11-28';
