import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  assessBalance,
  balanceAt,
  curve,
  dailyRate,
  measures,
  project,
  projectionRate,
  validateBudgetData,
} from '../../../src/engine';
import { cp, datasetA, empty } from './fixtures';

const withEnvelope = (monthly: number, extra = {}) => {
  const d = empty({ checkpoints: [cp('a', '2026-01-01', 1000000)], ...extra });
  d.budget.untrackedMonthly = monthly;
  return d;
};

describe('chosen envelope', () => {
  it('absent or provision off: unchanged behaviour', () => {
    const d = datasetA();
    expect(projectionRate(d).source).toBe('measured');
    expect(projectionRate(d).rate).toBe(dailyRate(d).rate);
    const off = withEnvelope(60000);
    off.budget.provisionEnabled = false;
    expect(projectionRate(off)).toMatchObject({ rate: 0, active: false, source: 'none' });
    expect(project(off, '2026-03-31').at(-1)!.balance).toBe(1000000);
  });
  it('active at once, without any history', () => {
    const d = withEnvelope(60000);
    expect(projectionRate(d, '2026-01-10')).toMatchObject({ active: true, source: 'chosen' });
    expect(projectionRate(d, '2026-01-10').rate).toBeCloseTo(60000 / 31, 6);
  });
  it('each full period totals exactly the envelope', () => {
    const d = withEnvelope(60001, { checkpoints: [cp('a', '2025-12-31', 1000000)] });
    const c = project(d, '2026-03-31');
    const at = (day: string) => c.find((p) => p.date === day)!.balance;
    expect(at('2026-01-31')).toBe(1000000 - 60001);
    expect(at('2026-02-28')).toBe(1000000 - 2 * 60001);
    expect(at('2026-03-31')).toBe(1000000 - 3 * 60001);
  });
  it('periods follow periodStartDay', () => {
    const d = withEnvelope(30000);
    d.budget.periodStartDay = 15;
    const c = project(d, '2026-03-14');
    // Period labelled 2026-01 ends 2026-01-14; the anchor is on 2026-01-01.
    expect(c.find((p) => p.date === '2026-01-14')!.balance).toBeLessThan(1000000);
    expect(c.find((p) => p.date === '2026-02-14')!.balance).toBe(
      c.find((p) => p.date === '2026-01-14')!.balance - 30000,
    );
  });
  it('balanceAt agrees with the curve', () => {
    const d = withEnvelope(60000);
    for (const day of ['2026-01-20', '2026-02-14', '2026-03-31'])
      expect(balanceAt(d, day)).toBe(project(d, '2026-03-31').find((p) => p.date === day)!.balance);
  });
  it('does not change the measure of the past', () => {
    const a = datasetA();
    const before = measures(a);
    a.budget.untrackedMonthly = 100000;
    expect(measures(a)).toEqual(before);
    expect(dailyRate(a).rate).toBe(3300);
    expect(curve(a, 3).length).toBeGreaterThan(0);
  });
  it('assessBalance keeps comparing with the measure', () => {
    const d = datasetA();
    const plain = assessBalance(d, '2026-03-01', 0);
    d.budget.untrackedMonthly = 1;
    expect(assessBalance(d, '2026-03-01', 0).state).toBe(plain.state);
  });
  it('validation', () => {
    const d = withEnvelope(60000);
    expect(validateBudgetData(d)).toEqual([]);
    for (const bad of [-1, 1.5, '600'])
      expect(
        validateBudgetData({ ...d, budget: { ...d.budget, untrackedMonthly: bad } }),
      ).not.toEqual([]);
  });
});

describe('exceptional spending', () => {
  const base = () =>
    empty({
      checkpoints: [
        cp('a', '2026-01-01', 100000),
        cp('b', '2026-02-01', 90000),
        cp('c', '2026-03-01', 80000),
      ],
    });
  it('absent or 0 gives identical results', () => {
    const a = base();
    const b = base();
    b.checkpoints[2]!.exceptional = undefined;
    expect(measures(b)).toEqual(measures(a));
    expect(dailyRate(b)).toEqual(dailyRate(a));
  });
  it('invalid values are rejected', () => {
    const d = base();
    for (const bad of [0, -5, 1.5])
      expect(
        validateBudgetData({ ...d, checkpoints: [{ ...d.checkpoints[0], exceptional: bad }] }),
      ).not.toEqual([]);
  });
  it('declaring X lowers the interval untracked by exactly X, and not the projection', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 50000 }), (x) => {
        const a = base();
        const b = base();
        b.checkpoints[2]!.exceptional = x;
        expect(measures(b)[1]!.untracked).toBe(measures(a)[1]!.untracked - x);
        expect(measures(b)[0]!.untracked).toBe(measures(a)[0]!.untracked);
        // The entered balance stays the truth: only the measured rate (a later input) moves.
        expect(project(b, '2026-03-01')).toEqual(project(a, '2026-03-01'));
        a.budget.provisionEnabled = b.budget.provisionEnabled = false;
        expect(project(b, '2026-06-01')).toEqual(project(a, '2026-06-01'));
      }),
    );
  });
  it('a short interval merges without losing its exceptional amount', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5000 }), fc.integer({ min: 1, max: 5000 }), (x, y) => {
        const d = empty({
          checkpoints: [
            cp('a', '2026-01-01', 100000),
            { ...cp('b', '2026-01-04', 99000), exceptional: x },
            { ...cp('c', '2026-02-01', 90000), exceptional: y },
          ],
        });
        const plain = empty({
          checkpoints: [cp('a', '2026-01-01', 100000), cp('c', '2026-02-01', 90000)],
        });
        const m = measures(d);
        expect(m).toHaveLength(1);
        expect(m[0]!.untracked).toBe(measures(plain)[0]!.untracked - x - y);
      }),
    );
  });
  it('assessBalance removes the exceptional amount', () => {
    const d = empty({
      checkpoints: [cp('a', '2026-01-01', 100000), cp('b', '2026-02-01', 90000)],
    });
    expect(assessBalance(d, '2026-03-01', 40000).state).toBe('unusual');
    expect(assessBalance(d, '2026-03-01', 40000, 50000).state).toBe('consistent');
  });
});
