import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  balanceAt,
  closeMonth,
  monthSummary,
  monthlyTable,
  envelopeStatus,
  periodLiving,
  validateBudgetData,
  reopenMonth,
} from '../../../src/engine';
import { cents, cp, datasetA, empty } from './fixtures';

describe('summary and closing (F6, §7.9-10)', () => {
  it('planned summary: opening + income - spending - untracked = closing balance', () => {
    const { planned } = monthSummary(datasetA(), '2026-12');
    expect(planned.income).toBe(cents(2400));
    expect(planned.fixedCharges).toBe(cents(800 + 90 + 30 + 40 + 25));
    expect(planned.variableSpending).toBe(cents(310));
    expect(
      planned.opening +
        planned.income -
        planned.fixedCharges -
        planned.variableSpending -
        planned.savings -
        planned.untracked,
    ).toBe(planned.closingBalance);
    expect(planned.untracked).toBe(3300 * 31);
  });
  it('without input, actual equals planned', () => {
    const s = monthSummary(datasetA(), '2026-12');
    expect(s.actual).toEqual(s.planned);
  });
  it('a real amount entered on an item changes spending and the actual closing balance (755 to 723)', () => {
    const d = datasetA();
    d.actuals = [{ itemId: 'groceries', month: '2026-12', amount: cents(250) + 3200 }];
    const s = monthSummary(d, '2026-12');
    expect(s.actual.variableSpending).toBe(s.planned.variableSpending + 3200);
    expect(s.actual.closingBalance).toBe(s.planned.closingBalance - 3200);
  });
  it('closing freezes the month: no longer recomputed, even if checkpoints change', () => {
    const d0 = datasetA();
    const d1 = closeMonth(d0, '2026-11');
    const frozen = monthSummary(d1, '2026-11');
    const changed = {
      ...d1,
      checkpoints: [cp('p2', '2026-11-15', cents(5000))],
      items: d1.items.slice(1),
    };
    expect(monthSummary(changed, '2026-11')).toEqual(frozen);
    expect(monthSummary({ ...d0, checkpoints: changed.checkpoints }, '2026-11')).not.toEqual(
      frozen,
    );
  });
  it('the next month opens with the closed closing balance', () => {
    const d1 = closeMonth(datasetA(), '2026-11');
    const closing = monthSummary(d1, '2026-11').actual.closingBalance;
    expect(balanceAt(d1, '2026-11-30')).toBe(closing);
    expect(monthSummary(d1, '2026-12').planned.opening).toBe(closing);
  });
  it('undoing the closing makes the month recomputable again', () => {
    const d0 = datasetA();
    const d2 = reopenMonth(closeMonth(d0, '2026-11'), '2026-11');
    expect(d2.closedMonths).toHaveLength(0);
    expect(monthSummary(d2, '2026-11')).toEqual(monthSummary(d0, '2026-11'));
  });
  it('closing the same month twice is refused', () => {
    expect(() => closeMonth(closeMonth(datasetA(), '2026-11'), '2026-11')).toThrow();
  });
});

describe('monthly table (F7, rule §7.1: every line counts)', () => {
  it('sum of the lines = summary totals; month statuses', () => {
    const d = closeMonth(datasetA(), '2026-10');
    const t = monthlyTable(d, '2026-10', 4);
    expect(t.months.map((m) => m.status)).toEqual(['closed', 'current', 'planned', 'planned']);
    t.months.forEach((m, i) => {
      const sum = (block: string) =>
        t.lines.filter((l) => l.block === block).reduce((s, l) => s + l.values[i]!, 0);
      expect(sum('income')).toBe(m.summary.income);
      expect(sum('fixed') + sum('variable')).toBe(
        m.summary.fixedCharges + m.summary.variableSpending + m.summary.savings,
      );
    });
  });
  it('left to live includes savings but not the provision', () => {
    const s = monthlyTable(datasetA(), '2026-12', 1).months[0]!.summary;
    expect(s.leftToLive).toBe(
      s.opening + s.income - s.fixedCharges - s.variableSpending - s.savings,
    );
  });
});

describe('closedDays', () => {
  it('closeMonth records the days that carried the estimate, only when given', () => {
    expect(closeMonth(datasetA(), '2026-11', 17).closedMonths[0]!.closedDays).toBe(17);
    expect(closeMonth(datasetA(), '2026-11').closedMonths[0]).not.toHaveProperty('closedDays');
  });
});

describe('living envelope of a closed month', () => {
  // No flows at all: every euro that leaves the account is untracked spending.
  const make = (
    envelope: number | undefined,
    cps = [cp('a', '2026-11-01', 100000), cp('b', '2026-11-15', 80000)],
  ) => {
    const d = empty({ checkpoints: cps });
    if (envelope !== undefined) d.budget.untrackedMonthly = envelope;
    return d;
  };

  it('closing without an envelope freezes nothing more than before', () => {
    const closed = closeMonth(make(undefined), '2026-11', 15);
    expect(closed.closedMonths[0]).not.toHaveProperty('living');
    expect(validateBudgetData(closed)).toEqual([]);
  });

  it('closing with an envelope freezes the envelope and what was spent, like envelopeStatus', () => {
    const d = make(60000);
    const closed = closeMonth(d, '2026-11');
    const living = closed.closedMonths[0]!.living!;
    const status = envelopeStatus(d, '2026-11-30')!;
    expect(living).toEqual({ budget: status.budget, spent: status.spent });
    expect(living.spent).toBe(20000);
    expect(validateBudgetData(closed)).toEqual([]);
  });

  it('the frozen figure does not move when the envelope or the balances change afterwards', () => {
    const closed = closeMonth(make(60000), '2026-11');
    const frozen = closed.closedMonths[0]!.living;
    const later = {
      ...closed,
      budget: { ...closed.budget, untrackedMonthly: 90000 },
      checkpoints: [...closed.checkpoints, cp('z', '2026-12-10', 1)],
    };
    expect(later.closedMonths[0]!.living).toEqual(frozen);
    expect(monthSummary(later, '2026-11')).toEqual(monthSummary(closed, '2026-11'));
  });

  it('is undefined without an envelope, provision off, no balance, or a period before the first balance', () => {
    expect(periodLiving(make(undefined), '2026-11')).toBeUndefined();
    const off = make(60000);
    off.budget.provisionEnabled = false;
    expect(periodLiving(off, '2026-11')).toBeUndefined();
    expect(periodLiving(make(60000, []), '2026-11')).toBeUndefined();
    expect(periodLiving(make(60000), '2026-09')).toBeUndefined();
  });

  it('a later balance completes an interval that straddles the end of the period', () => {
    const d = make(60000, [cp('a', '2026-11-20', 100000), cp('b', '2026-12-10', 40000)]);
    // 60 000 left the account over the 20 days after 20 Nov: 10 of them in November, 10 in December.
    expect(periodLiving(d, '2026-11')!.spent).toBe(30000);
    expect(periodLiving(d, '2026-12')!.spent).toBe(30000);
  });

  it('property: budget and spent are never negative and closing stays valid, whatever the balances', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 300000 }),
        fc.integer({ min: -200000, max: 300000 }),
        fc.integer({ min: 2, max: 28 }),
        (envelope, second, day) => {
          const d = make(envelope, [
            cp('a', '2026-11-01', 100000),
            cp('b', `2026-11-${String(day).padStart(2, '0')}`, second),
          ]);
          const living = periodLiving(d, '2026-11');
          if (!living) return true;
          const closed = closeMonth(d, '2026-11');
          return (
            living.budget >= 0 &&
            living.spent >= 0 &&
            validateBudgetData(closed).length === 0 &&
            closed.closedMonths[0]!.living!.spent === living.spent
          );
        },
      ),
    );
  });
});
