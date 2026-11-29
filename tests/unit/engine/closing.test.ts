import { describe, expect, it } from 'vitest';
import {
  balanceAt,
  closeMonth,
  monthSummary,
  monthlyTable,
  reopenMonth,
} from '../../../src/engine';
import { cents, cp, datasetA } from './fixtures';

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
