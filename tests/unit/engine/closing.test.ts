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
  it('income less charges and savings is what the month leaves; the rest went day to day', () => {
    const { planned } = monthSummary(datasetA(), '2026-10');
    expect(planned.income).toBe(cents(2400));
    expect(planned.fixedCharges).toBe(cents(800 + 90 + 30 + 40 + 25));
    expect(planned.variableSpending).toBe(0);
    expect(planned.leftToLive).toBe(
      planned.opening + planned.income - planned.fixedCharges - planned.savings,
    );
    // 33 a day once a balance is known (from 15 Oct).
    expect(planned.untracked).toBe(3300 * 16);
    expect(planned.closingBalance).toBe(planned.leftToLive - planned.untracked);
  });
  it('nothing is estimated in the months to come', () => {
    const { planned } = monthSummary(datasetA(), '2026-12');
    expect(planned.untracked).toBe(0);
    expect(planned.closingBalance).toBe(planned.leftToLive);
  });
  it('without input, actual equals planned', () => {
    const s = monthSummary(datasetA(), '2026-12');
    expect(s.actual).toEqual(s.planned);
  });
  it('a real amount entered on an item changes the charges and the closing balance', () => {
    const d = datasetA();
    d.actuals = [{ itemId: 'power', month: '2026-12', amount: cents(90) + 3200 }];
    const s = monthSummary(d, '2026-12');
    expect(s.actual.fixedCharges).toBe(s.planned.fixedCharges + 3200);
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
  it('what is left counts the savings, never the day-to-day spending', () => {
    const s = monthlyTable(datasetA(), '2026-12', 1).months[0]!.summary;
    expect(s.leftToLive).toBe(s.opening + s.income - s.fixedCharges - s.savings);
  });
});
