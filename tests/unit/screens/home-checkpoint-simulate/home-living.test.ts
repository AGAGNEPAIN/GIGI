import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { livingNow, type BudgetData } from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import {
  livingView,
  monthDetail,
  monthsView,
  perDay,
  upcoming,
} from '../../../../src/ui/screens/home-checkpoint-simulate/living-model';
import {
  overdraftBudget,
  salaryOn31Budget,
  shortMonthBudget,
} from '../../../../src/ui/screens/home-checkpoint-simulate/seeds';

const TODAY = '2026-11-28';

describe('"Il vous reste"', () => {
  it('gives the figure, the days it holds and the rows that explain it', () => {
    const v = livingView(fictionalBudget(), TODAY)!;
    expect(v).toMatchObject({
      left: 259000,
      perDay: 8600,
      nextIncome: { date: '2026-12-28', label: 'Salaire', type: 'base' },
      rows: { balance: 120000, income: 240000, charges: 101000, savings: 0, minBalance: 0 },
      oldBalanceDays: 13,
    });
  });

  it('says how much is missing before the pay', () => {
    const v = livingView(overdraftBudget(), '2026-11-20')!;
    expect(v).toMatchObject({ left: -1500, perDay: 0 });
  });

  it('measures the time left before the pay, never more than a full month', () => {
    const remaining = (today: string) => livingView(fictionalBudget(), today)!.remaining;
    expect(remaining('2026-11-28')).toBe(1);
    expect(remaining('2026-12-13')).toBeCloseTo(0.5);
    expect(remaining('2026-12-27')).toBeCloseTo(1 / 30);
    expect(livingView({ ...fictionalBudget(), incomes: [] }, TODAY)!.remaining).toBeUndefined();
  });

  it('is silent about a recent balance', () => {
    expect(livingView(fictionalBudget(), '2026-11-21')!.oldBalanceDays).toBeUndefined();
    expect(livingView(fictionalBudget(), '2026-11-22')!.oldBalanceDays).toBe(7);
  });

  it('a pay on the 31st comes on the 30th of November', () => {
    expect(livingView(salaryOn31Budget(), '2026-11-29')!.nextIncome!.date).toBe('2026-11-30');
  });

  it('is undefined without a balance', () => {
    expect(livingView({ ...fictionalBudget(), checkpoints: [] }, TODAY)).toBeUndefined();
  });

  it('property: the rows add up to the headline, to the unit shown', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -300000, max: 900000 }),
        fc.integer({ min: 0, max: 50000 }),
        (balance, minBalance) => {
          const d = shortMonthBudget();
          const data: BudgetData = {
            ...d,
            budget: { ...d.budget, minBalance },
            checkpoints: [{ id: 'c', date: '2026-11-15', amount: balance }],
          };
          const { left, rows } = livingView(data, TODAY)!;
          expect(rows.balance + rows.income - rows.charges - rows.savings - rows.minBalance).toBe(
            left,
          );
          const exact = livingNow(data, TODAY)!.left;
          expect(left).toBeLessThanOrEqual(exact);
          expect(exact - left).toBeLessThan(100);
        },
      ),
    );
  });

  it('rounds the daily figure down, and never shows a negative one', () => {
    expect(perDay(259000, 30)).toBe(8600);
    expect(perDay(-100, 3)).toBe(0);
  });
});

describe('"Les mois suivants"', () => {
  const months = (d: BudgetData) => monthsView(d, livingNow(d, TODAY)!);

  it('one figure when every month is the same', () => {
    const v = months(fictionalBudget())!;
    expect(v.usual.left).toBe(141500);
    expect(v.tight).toBeUndefined();
    expect(v.short).toBe(0);
  });

  it('names the tightest month and what makes it so', () => {
    const v = months(shortMonthBudget())!;
    expect(v.usual.left).toBe(101500);
    expect(v.tight).toMatchObject({ month: '2027-10', left: -18500 });
    expect(v.reason).toMatchObject({ label: 'Taxe foncière', amount: -120000 });
    expect(v.short).toBe(1);
  });

  it('nothing without an income', () => {
    expect(months({ ...fictionalBudget(), incomes: [] })).toBeUndefined();
  });

  it('details one of these months, and no other', () => {
    const d = shortMonthBudget();
    const m = monthDetail(d, TODAY, '2027-10')!;
    expect(m.operations.map((o) => o.label)).toContain('Taxe foncière');
    expect(m).toMatchObject({ income: 240000, charges: 218500, savings: 40000 });
    expect(monthDetail(d, TODAY, '2026-12')).toBeUndefined();
    expect(monthDetail(d, TODAY, '2030-01')).toBeUndefined();
  });
});

describe('"À venir"', () => {
  const next = (d: BudgetData, today: string) => upcoming(d, livingNow(d, today)!);

  it('lists what is still to come, from today on, not what is already past', () => {
    const v = next(fictionalBudget(), '2026-12-12');
    expect(v.next.map((o) => o.date)).toEqual(['2026-12-12', '2026-12-15', '2026-12-20']);
    expect(v.others).toEqual({ count: 0, total: 0 });
  });

  it('sums up what follows the first rows, and never announces a single one', () => {
    // Six operations: three rows, then the three others.
    const six = next(fictionalBudget(), TODAY);
    expect(six.next).toHaveLength(3);
    expect(six.others).toEqual({ count: 3, total: -(3000 + 4000 + 2500) });
    // Four left: all of them.
    const four = next(fictionalBudget(), '2026-12-10');
    expect(four.next).toHaveLength(4);
    expect(four.others.count).toBe(0);
  });

  it('keeps a charge that a small income covers before the pay', () => {
    const base = fictionalBudget();
    const salary = base.incomes.find((i) => i.id === 'salary')!;
    const data: BudgetData = {
      ...base,
      incomes: [
        ...base.incomes,
        {
          ...salary,
          id: 'help',
          label: 'Aide',
          type: 'bonus',
          dayOfMonth: 13,
          versions: [{ effectiveFrom: '2026-01-01', amount: 50000 }],
        },
      ],
    };
    const now = livingNow(data, '2026-12-13')!;
    const later = livingNow(data, '2026-12-11')!;
    expect(now.left).toBeGreaterThan(later.left);
    // On the 11th the lowest point is before the help: what follows changes nothing, yet it is still to come.
    expect(later.later.map((o) => o.itemId)).toContain('help');
    expect(upcoming(data, later).next[0]!.date).toBe('2026-12-12');
    const all = [...later.operations, ...later.later].filter((o) => o.date >= '2026-12-11');
    const v = upcoming(data, later);
    expect(v.next.length + v.others.count).toBe(all.length);
  });
});
