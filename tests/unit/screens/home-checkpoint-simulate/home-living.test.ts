import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { livingNow, type BudgetData } from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import {
  livingView,
  monthDetail,
  monthsView,
  perDay,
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
