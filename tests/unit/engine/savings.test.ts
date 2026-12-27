import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  assessBalance,
  balanceAt,
  curve,
  keepAdjustedSavings,
  lowPoint,
  maxAffordableAmount,
  measures,
  monthlyTable,
  occurrencesBetween,
  project,
  riskyMonths,
  savingsDeposits,
  validateBudgetData,
  withAdjustedSavings,
  type BudgetData,
} from '../../../src/engine';
import { simulateFromPurchase } from '../../../src/engine/simulation-from';
import { cents, cp, empty, income, item } from './fixtures';

/** Pay on the 29th, savings on the 1st, 800 of charges, a 1,000 envelope: tight at the end of February. */
function budget(savings: number, balance = cents(2000), extra = {}): BudgetData {
  const d = empty({
    incomes: [income('salary', cents(2740), 29, { start: '2027-01-01' })],
    items: [
      item('charges', 'Charges', 'recurring', cents(820), { dayOfMonth: 2, start: '2027-01-01' }),
      item('savings', 'Savings', 'savings', savings, {
        dayOfMonth: 1,
        start: '2027-02-01',
        ...extra,
      }),
    ],
    checkpoints: [cp('a', '2026-12-26', balance)],
  });
  return { ...d, budget: { ...d.budget, untrackedMonthly: cents(1000) } };
}
const amounts = (d: BudgetData, until = '2027-12-31') =>
  savingsDeposits(d, until).map((x) => x.amount);

describe('adjustable savings', () => {
  it('keeps the default amount when there is room', () => {
    expect(new Set(amounts(budget(cents(500))))).toEqual(new Set([cents(500)]));
  });

  it('lowers the deposit instead of forecasting an overdraft, and never raises it', () => {
    const fixed = budget(cents(1100), cents(2000), { fixedAmount: true });
    expect(riskyMonths(curve(fixed), 0).length).toBeGreaterThan(0);
    const d = budget(cents(1100));
    expect(riskyMonths(curve(d), 0)).toEqual([]);
    expect(amounts(d).some((x) => x < cents(1100))).toBe(true);
    expect(amounts(d).every((x) => x >= 0 && x <= cents(1100) && x % 100 === 0)).toBe(true);
  });

  it('saves nothing when the month is short anyway, and still shows the risk', () => {
    const d = budget(cents(700), cents(300));
    expect(amounts(d)[0]).toBe(0);
    expect(riskyMonths(curve(d), 0).length).toBeGreaterThan(0);
  });

  it('gives the same figures everywhere (curve, balance of a day, table, occurrences)', () => {
    const d = budget(cents(1100));
    const c = project(d, '2027-06-30');
    for (const p of c) expect(balanceAt(d, p.date)).toBe(p.balance);
    const t = monthlyTable(d, '2027-01', 6);
    expect(t.lines.find((l) => l.id === 'savings')!.values).toEqual([
      0,
      ...amounts(d, '2027-06-30'),
    ]);
    expect(t.months.at(-1)!.summary.closingBalance).toBe(c.at(-1)!.balance);
  });

  it('does not depend on how far the projection looks', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 200000 }),
        fc.integer({ min: 0, max: 300000 }),
        fc.integer({ min: 1, max: 31 }),
        (savings, balance, dayOfMonth) => {
          const d = budget(savings, balance, { dayOfMonth });
          const long = savingsDeposits(d, '2027-12-31');
          const short = savingsDeposits(d, '2027-05-15');
          expect(short).toEqual(long.slice(0, short.length));
          const resolved = withAdjustedSavings(d, '2027-12-31');
          expect(savingsDeposits(resolved, '2027-12-31')).toEqual([]);
          expect(project(resolved, '2027-12-31')).toEqual(project(d, '2027-12-31'));
          for (const x of long) {
            expect(x.amount).toBeGreaterThanOrEqual(0);
            expect(x.amount).toBeLessThanOrEqual(x.planned);
          }
        },
      ),
      { numRuns: 60 },
    );
  });

  it('a purchase lowers the savings first, and says by how much', () => {
    const d = budget(cents(700));
    const r = simulateFromPurchase(d, { amount: cents(800), date: '2027-02-10', mode: 'once' });
    expect(r.savingsCut).toBeGreaterThan(0);
    const small = simulateFromPurchase(d, { amount: 100, date: '2027-06-10', mode: 'once' });
    expect(small).toMatchObject({ verdict: 'yes', savingsCut: 0 });
    // A deposit made before the purchase is not taken back.
    const max = maxAffordableAmount(d, '2027-06-10')!;
    const at = (amount: number) =>
      simulateFromPurchase(d, { amount, date: '2027-06-10', mode: 'once' }).verdict;
    expect(at(max)).toBe('yes');
    expect(at(max + 1)).not.toBe('yes');
    expect(lowPoint(r.curveWithout).balance).toBe(lowPoint(curve(d)).balance);
  });

  it('a lowered month does not refuse every small purchase', () => {
    const d = budget(cents(1100));
    expect(
      simulateFromPurchase(d, { amount: cents(20), date: '2027-03-31', mode: 'once' }).verdict,
    ).toBe('yes');
  });

  it('keeps the lowered deposits when a balance is entered, so they are not measured as spending', () => {
    const d = budget(cents(1100));
    const first = savingsDeposits(d, '2027-02-10')[0]!;
    expect(first.amount).toBeLessThan(cents(1100));
    const day = '2027-02-10';
    const real = balanceAt(d, day);
    const kept = keepAdjustedSavings(d, day);
    expect(kept.items[1]!.adjustments).toEqual([{ date: '2027-02-01', amount: first.amount }]);
    expect(validateBudgetData(kept)).toEqual([]);
    const next = { ...kept, checkpoints: [...kept.checkpoints, cp('b', day, real)] };
    expect(
      occurrencesBetween(next, '2027-02-01', '2027-02-01').find((o) => o.nature === 'savings')!
        .amount,
    ).toBe(first.amount);
    // The spending measured is exactly the envelope's pace, not the envelope minus the missing savings.
    expect(assessBalance(kept, day, real).untracked).toBe(measures(next)[0]!.untracked);
    expect(measures(next)[0]!.untracked).toBeGreaterThan(cents(1400));
    expect(keepAdjustedSavings(budget(cents(500)), day)).toEqual(budget(cents(500)));
  });

  it('validates the new fields', () => {
    expect(validateBudgetData(budget(1, 1, { fixedAmount: 'yes' }))).toHaveLength(1);
    expect(
      validateBudgetData(budget(1, 1, { adjustments: [{ date: '2027-02-01', amount: -1 }] })),
    ).toHaveLength(1);
  });
});
