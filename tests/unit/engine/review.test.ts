import { describe, expect, it } from 'vitest';
import {
  applyScenario,
  assessBalance,
  balanceAt,
  closeMonth,
  compareScenarios,
  curve,
  dailyRate,
  flowBetween,
  monthSummary,
  occurrencesBetween,
  simulate,
  todayView,
} from '../../../src/engine';
import { cents, cp, datasetA, empty, item } from './fixtures';

const spreadItem = (extra = {}) =>
  item('t', 'Tax', 'recurring', 120000, {
    dayOfMonth: 10,
    start: '2026-01-10',
    spread: { installments: 12 },
    ...extra,
  });

describe('spread items', () => {
  it('stop at their end date', () => {
    const d = empty({ items: [spreadItem({ end: '2026-03-31' })] });
    expect(
      occurrencesBetween(d, '2026-01-01', '2026-12-31').filter((o) => o.itemId === 't'),
    ).toHaveLength(3);
  });
  it('are removed from the future by a scenario and stopped by an event', () => {
    const base = empty({ items: [spreadItem()], checkpoints: [cp('a', '2026-02-01', 0)] });
    const removed = applyScenario(base, { id: 's', name: 's', remove: ['t'], changes: [] });
    expect(flowBetween(removed, '2026-02-01', '2026-12-31').expenses).toBe(0);
    const stopped = {
      ...base,
      events: [{ id: 'e', name: 'e', date: '2026-04-01', activates: [], stops: ['t'] }],
    };
    expect(
      occurrencesBetween(stopped, '2026-01-01', '2026-12-31').filter((o) => o.itemId === 't'),
    ).toHaveLength(3);
  });
  it('never date an installment before the start date', () => {
    const d = empty({ items: [spreadItem({ dayOfMonth: 5, start: '2026-01-10' })] });
    const first = occurrencesBetween(d, '2026-01-01', '2026-12-31').find((o) => o.itemId === 't')!;
    expect(first.date).toBe('2026-01-10');
  });
  it('an invalid installment count yields nothing instead of crashing', () => {
    const d = empty({ items: [spreadItem({ spread: { installments: 0 } })] });
    expect(occurrencesBetween(d, '2026-01-01', '2026-12-31')).toEqual([]);
  });
});

describe('shared variable items', () => {
  it('reimburse only the days that are shared (from the sharing start)', () => {
    const d = empty({
      items: [
        item('v', 'Groceries', 'variable', 3000, {
          sharing: { person: 'X', rateBp: 5000, start: '2026-11-16' },
        }),
      ],
    });
    const f = flowBetween(d, '2026-10-31', '2026-11-30');
    expect(f.expenses).toBe(3000);
    expect(f.income).toBe(750); // 15 of 30 days at 50 %
  });
  it('savings items are never shared', () => {
    const d = empty({
      items: [
        item('s', 'Savings', 'savings', 1000, {
          dayOfMonth: 5,
          sharing: { person: 'X', rateBp: 5000, start: '2026-01-01' },
        }),
      ],
    });
    expect(
      occurrencesBetween(d, '2026-01-01', '2026-03-31').filter((o) => o.nature === 'reimbursement'),
    ).toEqual([]);
  });
});

describe('empty and invalid input', () => {
  it('compareScenarios on an empty budget returns no low point instead of throwing', () => {
    const r = compareScenarios(empty(), [{ id: 'a', name: 'a', remove: [], changes: [] }]);
    expect(r[0]!.lowPoint).toBeUndefined();
  });
  it('simulate validates its input', () => {
    const d = datasetA();
    expect(() => simulate(d, { amount: 100, date: '2026-11-20', mode: 'once' }, 0)).toThrow();
    expect(() => simulate(d, { amount: -5, date: '2026-11-20', mode: 'once' })).toThrow();
    expect(() =>
      simulate(d, { amount: 100, date: '2026-11-20', mode: 'spread', installments: 0 }),
    ).toThrow();
  });
  it('a spread purchase without a count is a single payment', () => {
    const r = simulate(datasetA(), { amount: 5000, date: '2026-11-20', mode: 'spread' });
    expect(Number.isFinite(r.curveWith.at(-1)!.balance)).toBe(true);
    expect(r.curveWithout.at(-1)!.balance - r.curveWith.at(-1)!.balance).toBe(5000);
  });
  it('a day of month of 0 is clamped to the 1st, not silently dropped', () => {
    const d = empty({
      items: [item('p', 'P', 'recurring', 1000, { dayOfMonth: 0 })],
      checkpoints: [cp('a', '2025-12-31', 0)],
    });
    expect(curve(d, 3).at(-1)!.balance).toBe(-2000);
  });
});

describe('closed months propagate (§7.9)', () => {
  it('the curve and the balance agree on a closed month, and the next month stays consistent', () => {
    const d = datasetA();
    d.actuals = [{ itemId: 'groceries', month: '2026-11', amount: cents(250) + 3200 }];
    const closed = closeMonth(d, '2026-11');
    const frozen = monthSummary(closed, '2026-11').actual.closingBalance;
    expect(balanceAt(closed, '2026-11-30')).toBe(frozen);
    expect(curve(closed).find((p) => p.date === '2026-11-30')!.balance).toBe(frozen);
    const dec = monthSummary(closed, '2026-12').planned;
    expect(dec.opening).toBe(frozen);
    // The extra groceries of the measured interval are no longer counted as untracked spending.
    expect(dailyRate(closed).rate).toBeLessThan(3300);
    expect(dec.untracked).toBe(Math.round(dailyRate(closed).rate * 31));
  });
  it('closing a second month leaves the first untouched', () => {
    const one = closeMonth(datasetA(), '2026-11');
    const first = monthSummary(one, '2026-11');
    const two = closeMonth(one, '2026-12');
    expect(monthSummary(two, '2026-11')).toEqual(first);
  });
});

describe('guard rail and history', () => {
  it('flags a balance far too high as well as far too low', () => {
    const d = datasetA();
    const expected = assessBalance(d, '2026-12-15', 0).expected!;
    expect(assessBalance(d, '2026-12-15', expected + 1_000_000).state).toBe('unusual');
  });
  it('one month of history is counted in calendar months (1 Feb to 1 Mar is enough)', () => {
    const d = empty({ checkpoints: [cp('a', '2026-02-01', 100000), cp('b', '2026-03-01', 90000)] });
    expect(dailyRate(d).active).toBe(true);
  });
  it('merged checkpoints are reported as insufficient history, not as missing', () => {
    const d = empty({ checkpoints: [cp('a', '2026-02-01', 100000), cp('b', '2026-02-03', 90000)] });
    expect(dailyRate(d).reason).toBe('insufficient-history');
  });
});

describe('Today view before the anchor', () => {
  it('ignores occurrences already in the entered balance', () => {
    const t = todayView(datasetA(), '2026-11-10')!;
    expect(t.upcoming.every((u) => u.date > '2026-11-15')).toBe(true);
  });
});
