import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  balanceAt,
  envelopeDaily,
  envelopeStatus,
  project,
  untrackedBetween,
} from '../../../src/engine';
import { cp, empty } from './fixtures';

const make = (cps: ReturnType<typeof cp>[], monthly = 60000, startDay = 1) => {
  const d = empty({ checkpoints: cps });
  d.budget.untrackedMonthly = monthly;
  d.budget.periodStartDay = startDay;
  return d;
};

describe('envelopeStatus', () => {
  it('is undefined without envelope, provision or checkpoint', () => {
    const d = make([cp('a', '2026-01-01', 100000)]);
    delete d.budget.untrackedMonthly;
    expect(envelopeStatus(d, '2026-01-10')).toBeUndefined();
    const off = make([cp('a', '2026-01-01', 100000)]);
    off.budget.provisionEnabled = false;
    expect(envelopeStatus(off, '2026-01-10')).toBeUndefined();
    expect(envelopeStatus(make([]), '2026-01-10')).toBeUndefined();
  });

  it('a single checkpoint: nothing spent, budget from the next day', () => {
    const s = envelopeStatus(make([cp('a', '2026-01-01', 100000)]), '2026-01-01')!;
    expect(s.spent).toBe(0);
    expect(Math.abs(s.budget - 58065)).toBeLessThanOrEqual(1);
    expect(s.remaining).toBe(s.budget);
    expect(s.asOf).toBe('2026-01-01');
  });

  it('measures what was spent and what is left', () => {
    // Expected 100000 at 15 Jan (no flows); real 80000 -> 20000 spent over 14 days, all in January.
    const d = make([cp('a', '2026-01-01', 100000), cp('b', '2026-01-15', 80000)]);
    const s = envelopeStatus(d, '2026-01-15')!;
    expect(s.spent).toBe(20000);
    expect(s.remaining).toBe(s.budget - 20000);
    expect(s.daysLeft).toBe(16);
    expect(s.perDay).toBeCloseTo(s.remaining / 16, 6);
  });

  it('exceptional spending is not counted as spent', () => {
    const d = make([
      cp('a', '2026-01-01', 100000),
      { ...cp('b', '2026-01-15', 80000), exceptional: 12000 },
    ]);
    const s = envelopeStatus(d, '2026-01-15')!;
    expect(s.spent).toBe(8000);
    expect(s.exceptional).toBe(12000);
  });

  it('over the envelope: remaining is negative, future spending keeps the planned pace', () => {
    const d = make([cp('a', '2026-01-01', 100000), cp('b', '2026-01-15', 10000)]);
    const s = envelopeStatus(d, '2026-01-15')!;
    expect(s.remaining).toBeLessThan(0);
    expect(s.perDay).toBe(0);
    const future = envelopeDaily(d, '2026-01-15', '2026-01-31').reduce((a, e) => a + e.amount, 0);
    expect(future).toBeGreaterThan(0);
    expect(future).toBeLessThan(60000);
  });

  it('under-spending is assumed to be spent: the future equals the remaining envelope', () => {
    const d = make([cp('a', '2026-01-01', 100000), cp('b', '2026-01-15', 99000)]);
    const s = envelopeStatus(d, '2026-01-15')!;
    const future = envelopeDaily(d, '2026-01-15', '2026-01-31').reduce((a, e) => a + e.amount, 0);
    expect(future).toBe(s.remaining);
  });

  it('an interval across two periods is split pro rata', () => {
    const d = make([cp('a', '2026-01-21', 100000), cp('b', '2026-02-10', 80000)]);
    // 20 000 over 20 days; 10 of them fall in February.
    expect(envelopeStatus(d, '2026-02-10')!.spent).toBe(10000);
  });

  it('follows periodStartDay', () => {
    const d = make([cp('a', '2026-01-20', 100000), cp('b', '2026-02-01', 90000)], 60000, 15);
    const s = envelopeStatus(d, '2026-02-01')!;
    expect(s.period).toBe('2026-02');
    expect(s.spent).toBe(Math.round((10000 * 12) / 12));
  });
});

describe('projection with an envelope', () => {
  it('without any measured interval, identical to a flat envelope', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 28 }),
        fc.integer({ min: 0, max: 500000 }),
        fc.integer({ min: 1, max: 31 }),
        (day, monthly, startDay) => {
          const d = make(
            [cp('a', `2026-03-${String(day).padStart(2, '0')}`, 1000000)],
            monthly,
            startDay,
          );
          const from = `2026-03-${String(day).padStart(2, '0')}`;
          const flat = envelopeDaily(d, from, '2026-06-30');
          const total = untrackedBetween(d, from, '2026-06-30');
          expect(total).toBe(flat.reduce((a, e) => a + e.amount, 0));
          const next = flat.filter((e) => e.date > '2026-04-30' && e.date <= '2026-05-31');
          if (startDay === 1) expect(next.reduce((a, e) => a + e.amount, 0)).toBe(monthly);
        },
      ),
    );
  });

  it('later periods are untouched by the remaining envelope', () => {
    const d = make([cp('a', '2026-01-01', 100000), cp('b', '2026-01-15', 10000)]);
    const feb = envelopeDaily(d, '2026-01-15', '2026-02-28').filter((e) => e.date > '2026-01-31');
    expect(feb.reduce((a, e) => a + e.amount, 0)).toBe(60000);
  });

  it('balanceAt agrees with the curve and ignores later checkpoints', () => {
    const d = make([
      cp('a', '2026-01-01', 100000),
      cp('b', '2026-01-15', 80000),
      cp('c', '2026-02-20', 50000),
    ]);
    const only = make([cp('a', '2026-01-01', 100000), cp('b', '2026-01-15', 80000)]);
    const c = project(only, '2026-02-10');
    expect(balanceAt(d, '2026-02-10')).toBe(c.find((p) => p.date === '2026-02-10')!.balance);
  });

  it('a checkpoint less than 7 days after the previous one does not move the measured day', () => {
    const d = make([cp('a', '2026-01-01', 100000), cp('b', '2026-01-04', 95000)]);
    expect(envelopeStatus(d, '2026-01-04')!.asOf).toBe('2026-01-01');
  });
});
