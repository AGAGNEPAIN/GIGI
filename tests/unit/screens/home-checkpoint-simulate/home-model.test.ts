import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  dailyRate,
  endOfMonth,
  expectedBalance,
  lowPoint,
  type BudgetData,
} from '../../../../src/engine';
import { fictionalBudget, fictionalBudgetWithoutProvision } from '../../../../src/demo/fiction';
import {
  homeStateTokens,
  homeView,
} from '../../../../src/ui/screens/home-checkpoint-simulate/home-model';
import {
  overdraftBudget,
  staleBannersBudget,
} from '../../../../src/ui/screens/home-checkpoint-simulate/seeds';

const TODAY = '2026-11-28';

/**
 * Fiction data with a low balance on 15 Nov (the earlier balance is tuned so the untracked rate stays 33 € a day):
 * the salary of the 28th comes after the low point of November, so that month ends positive.
 */
function lowBalanceBeforeSalary(): BudgetData {
  const d = fictionalBudget();
  const bare: BudgetData = { ...d, checkpoints: [] };
  const earlier = 25000 + 3300 * 31 - expectedBalance(bare, '2026-10-15', 0, '2026-11-15');
  return {
    ...d,
    checkpoints: [
      { id: 'a', date: '2026-10-15', amount: earlier },
      { id: 'b', date: '2026-11-15', amount: 25000 },
    ],
  };
}

describe('homeView', () => {
  it('normal budget: end of month, lowest point and last balance come from the engine', () => {
    const v = homeView(fictionalBudget(), TODAY)!;
    expect(v.month).toBe('2026-11');
    expect(v.endOfMonth).toEqual({ date: '2026-11-30', balance: 292505 });
    expect(v.overdraft).toBe(false);
    expect(v.lowPoint).toEqual({ date: '2026-12-27', balance: 77901 });
    expect(v.lastBalance).toEqual({ id: 'cp-nov', date: '2026-11-15', amount: 120000 });
    expect(v.riskyMonths).toEqual([]);
    expect(v.estimate).toBe(false);
    expect(v.staleBalanceDays).toBeUndefined();
    expect(v.staleBackupDays).toBeUndefined();
    expect(homeStateTokens(v)).toBe('normal');
  });

  it('shows only the days still ahead: the curve starts today, the lowest point is never in the past', () => {
    const v = homeView(fictionalBudget(), TODAY)!;
    expect(v.points[0]!.date).toBe(TODAY);
    expect(v.points.at(-1)!.date).toBe('2027-10-31');
    expect(v.lowPoint.date >= TODAY).toBe(true);
  });

  it('negative projected balance: the end of the month is below zero, one risky month, the next income is named', () => {
    const v = homeView(overdraftBudget(), '2026-11-20')!;
    expect(v.endOfMonth).toEqual({ date: '2026-11-30', balance: -57495 });
    expect(v.overdraft).toBe(true);
    expect(v.lowPoint).toEqual({ date: '2026-11-30', balance: -57495 });
    expect(v.riskyMonths.map((r) => r.month)).toEqual(['2026-11']);
    expect(v.nextIncome).toMatchObject({ date: '2026-12-01', label: 'Salaire', type: 'base' });
    expect(homeStateTokens(v)).toBe('negative risk');
  });

  it('a risky month with a positive end of month: risk without overdraft', () => {
    const v = homeView(lowBalanceBeforeSalary(), '2026-11-20')!;
    expect(v.overdraft).toBe(false);
    expect(v.riskyMonths[0]!.month).toBe('2026-11');
    expect(v.riskyMonths[0]!.lowPoint).toEqual({ date: '2026-11-27', balance: -29496 });
    expect(v.lowPoint.date).toBe('2026-11-27');
    expect(homeStateTokens(v)).toBe('risk');
  });

  it('a month that was risky only in the past is not reported', () => {
    // Low point on 27 Nov, but today is 28 Nov: that day is behind us.
    const v = homeView(lowBalanceBeforeSalary(), TODAY)!;
    expect(v.riskyMonths.map((r) => r.month)).not.toContain('2026-11');
  });

  it('first use: no provision can be estimated, the figures are an estimate', () => {
    const v = homeView(fictionalBudgetWithoutProvision(), TODAY)!;
    expect(v.estimate).toBe(true);
    expect(v.endOfMonth.balance).toBe(342005);
    expect(homeStateTokens(v)).toBe('first');
  });

  it('a provision turned off by the user is not "first use"', () => {
    const d = fictionalBudget();
    const off: BudgetData = { ...d, budget: { ...d.budget, provisionEnabled: false } };
    expect(homeView(off, TODAY)!.estimate).toBe(false);
  });

  it('stale balance: more than 30 days (41 days with the fiction-stale seed day)', () => {
    const v = homeView(fictionalBudget(), '2026-12-26', '2026-10-26')!;
    expect(v.staleBalanceDays).toBe(41);
    expect(v.staleBackupDays).toBe(61);
    expect(v.month).toBe('2026-12');
    expect(homeStateTokens(v)).toBe('normal stale-balance stale-backup');
  });

  it('the fiction-banners seed: both reminders in November, a 33 EUR untracked rate, no risk', () => {
    const d = staleBannersBudget();
    const v = homeView(d, '2026-11-28', '2026-10-25')!;
    expect(v.month).toBe('2026-11');
    expect(v.lastBalance.date).toBe('2026-10-18');
    expect(v.lastBalance.amount).toBe(120000);
    expect(v.staleBalanceDays).toBe(41);
    expect(v.staleBackupDays).toBe(34);
    expect(v.estimate).toBe(false);
    expect(v.riskyMonths).toEqual([]);
    expect(dailyRate(d)).toMatchObject({ active: true, rate: 3300 });
  });

  it('30 days is not stale, 31 days is', () => {
    expect(homeView(fictionalBudget(), '2026-12-15')!.staleBalanceDays).toBeUndefined();
    expect(homeView(fictionalBudget(), '2026-12-16')!.staleBalanceDays).toBe(31);
    expect(
      homeView(fictionalBudget(), '2026-12-15', '2026-11-15')!.staleBackupDays,
    ).toBeUndefined();
    expect(homeView(fictionalBudget(), '2026-12-16', '2026-11-15')!.staleBackupDays).toBe(31);
  });

  it('never backed up: no backup banner', () => {
    expect(homeView(fictionalBudget(), '2027-03-01')!.staleBackupDays).toBeUndefined();
  });

  it('no balance at all: nothing to show', () => {
    const empty: BudgetData = { ...fictionalBudget(), checkpoints: [] };
    expect(homeView(empty, TODAY)).toBeUndefined();
    expect(homeStateTokens(undefined)).toBe('no-balance');
  });

  it('a balance dated after today starts the curve on that day', () => {
    const d = fictionalBudget();
    const v = homeView(d, '2026-11-10')!;
    expect(v.points[0]!.date).toBe('2026-11-15');
  });

  it('property: the lowest point is the minimum of the curve and the month end is the last day of the month', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -500000, max: 900000 }),
        fc.integer({ min: 16, max: 28 }),
        (balance, day) => {
          const d = fictionalBudget();
          const data: BudgetData = {
            ...d,
            checkpoints: [d.checkpoints[0]!, { ...d.checkpoints[1]!, amount: balance }],
          };
          const today = `2026-11-${day}`;
          const v = homeView(data, today)!;
          expect(v.lowPoint.balance).toBe(lowPoint(v.points).balance);
          expect(v.points.every((p) => p.balance >= v.lowPoint.balance)).toBe(true);
          expect(v.endOfMonth.date).toBe(endOfMonth('2026-11'));
          expect(v.overdraft).toBe(v.endOfMonth.balance < 0);
          // Every risky month really dips below the safety minimum.
          expect(v.riskyMonths.every((r) => r.lowPoint.balance < data.budget.minBalance)).toBe(
            true,
          );
        },
      ),
      { numRuns: 40 },
    );
  });
});
