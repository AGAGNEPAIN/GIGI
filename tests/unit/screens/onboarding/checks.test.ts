import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import type { BudgetData, Item } from '../../../../src/engine';
import {
  checkBudget,
  currentAmount,
  fixedChargesPerMonth,
  monthlyEquivalent,
  typicalIncome,
} from '../../../../src/engine/checks';

const codes = (d: BudgetData) => checkBudget(d).map((c) => c.code);
const item = (id: string, category: string, amount: number, extra: Partial<Item> = {}): Item => ({
  id,
  label: id,
  category,
  type: 'recurring',
  periodicity: 'monthly',
  dayOfMonth: 5,
  start: '2026-01-01',
  versions: [{ effectiveFrom: '2026-01-01', amount }],
  ...extra,
});

describe('monthly equivalents', () => {
  it('spreads the periodicities over a month', () => {
    expect(monthlyEquivalent(1200, 'monthly')).toBe(1200);
    expect(monthlyEquivalent(1200, 'quarterly')).toBe(400);
    expect(monthlyEquivalent(1200, 'yearly')).toBe(100);
    expect(monthlyEquivalent(1200, 'every-n-months', 4)).toBe(300);
    expect(monthlyEquivalent(1200, 'every-n-months')).toBe(0);
    expect(monthlyEquivalent(1200, 'one-off')).toBe(0);
  });
  it('reads the amount in force', () => {
    expect(
      currentAmount([
        { effectiveFrom: '2026-06-01', amount: 20 },
        { effectiveFrom: '2026-01-01', amount: 10 },
      ]),
    ).toBe(20);
  });
  it('totals the typical month of the fictional budget', () => {
    const d = fictionalBudget();
    expect(typicalIncome(d)).toBe(240000);
    expect(fixedChargesPerMonth(d)).toBe(98500);
  });
});

describe('coherence checks', () => {
  it('finds nothing wrong with the fictional budget', () => {
    expect(codes(fictionalBudget())).toEqual([]);
  });
  it('reports no income and no item', () => {
    const d = { ...fictionalBudget(), incomes: [], items: [] };
    expect(codes(d)).toEqual(['no-income', 'no-item']);
  });
  it('reports charges above income on a typical month, with the totals', () => {
    const d = fictionalBudget();
    const big = { ...d, items: [...d.items, item('car', 'Transport', 300000)] };
    const c = checkBudget(big).find((x) => x.code === 'charges-exceed-income')!;
    expect(c.income).toBe(240000);
    expect(c.charges).toBe(98500 + 300000);
  });
  it('does not count one-off or spread items in a typical month', () => {
    const d = fictionalBudget();
    const more = {
      ...d,
      items: [
        ...d.items,
        item('tax', 'Taxes', 9_000_000, { type: 'one-off', periodicity: 'one-off' }),
        item('works', 'Taxes', 9_000_000, { spread: { installments: 10 } }),
      ],
    };
    expect(codes(more)).toEqual([]);
  });
  it('flags a salary that does not match the day the month starts', () => {
    const d = fictionalBudget();
    const c = checkBudget({ ...d, budget: { ...d.budget, periodStartDay: 5 } }).find(
      (x) => x.code === 'salary-day-outside-period',
    )!;
    expect(c).toMatchObject({ salaryDay: 28, periodStartDay: 5 });
    expect(codes({ ...d, budget: { ...d.budget, periodStartDay: 28 } })).toEqual([]);
    expect(codes({ ...d, budget: { ...d.budget, periodStartDay: 1 } })).toEqual([]);
  });
  it('flags an amount far above its category peers (an annual amount typed as monthly)', () => {
    const d = fictionalBudget();
    const wrong = {
      ...d,
      items: [...d.items, item('car2', 'Assurances', 48000)],
    };
    const c = checkBudget(wrong).find((x) => x.code === 'amount-outlier')!;
    expect(c).toMatchObject({
      itemId: 'car2',
      category: 'Assurances',
      amount: 48000,
      peerMedian: 4000,
    });
  });
  it('does not flag an amount when it is alone in its category or only a bit larger', () => {
    const d = fictionalBudget();
    expect(codes({ ...d, items: [...d.items, item('x', 'Alone', 9_000_000)] })).not.toContain(
      'amount-outlier',
    );
    expect(codes({ ...d, items: [...d.items, item('x', 'Assurances', 20000)] })).not.toContain(
      'amount-outlier',
    );
  });
  it('reports the months whose income does not cover the charges and the savings', () => {
    const d = fictionalBudget();
    const tax = item('tax', 'Taxes', 150000, { periodicity: 'yearly', start: '2027-03-05' });
    const c = checkBudget({ ...d, items: [...d.items, tax] }).find((x) => x.code === 'month-short');
    expect(c).toMatchObject({ month: '2027-03', missing: 8500, months: 1 });
  });
  it('reports money missing before the next pay first, without a month', () => {
    const d = fictionalBudget();
    const poor = { ...d, checkpoints: [{ id: 'a', date: '2026-11-15', amount: 1000 }] };
    const c = checkBudget(poor).find((x) => x.code === 'month-short')!;
    expect(c).toMatchObject({ missing: 1500, months: 1 });
    expect(c.month).toBeUndefined();
  });
  it('uses the safety threshold of the budget', () => {
    const d = fictionalBudget();
    const tight = { ...d, budget: { ...d.budget, minBalance: 10_000_000 } };
    expect(codes(tight)).toContain('month-short');
  });
  it('looks at no month without a checkpoint', () => {
    const d = { ...fictionalBudget(), checkpoints: [] };
    expect(codes(d)).not.toContain('month-short');
  });
});
