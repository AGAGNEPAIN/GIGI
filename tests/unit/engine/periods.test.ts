import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  daysInPeriod,
  diffDays,
  endOfMonth,
  fromDayNumber,
  monthOf,
  periodEnd,
  periodOf,
  periodsBetween,
  periodStart,
  startOfMonth,
  toDayNumber,
} from '../../../src/engine';

const startDays = Array.from({ length: 31 }, (_, i) => i + 1);

describe('periods: examples', () => {
  it('start day 31: the period ends the day before the clamped boundary', () => {
    expect([periodStart('2026-11', 31), periodEnd('2026-11', 31)]).toEqual([
      '2026-10-31',
      '2026-11-29',
    ]);
    expect([periodStart('2026-12', 31), periodEnd('2026-12', 31)]).toEqual([
      '2026-11-30',
      '2026-12-30',
    ]);
  });
  it('clamping: 31 in February, April and November, 30 in February', () => {
    expect(periodEnd('2026-02', 31)).toBe('2026-02-27'); // boundary 28 Feb
    expect(periodEnd('2028-02', 31)).toBe('2028-02-28'); // boundary 29 Feb (leap)
    expect(periodEnd('2026-04', 31)).toBe('2026-04-29'); // boundary 30 Apr
    expect(periodEnd('2026-11', 31)).toBe('2026-11-29');
    expect(periodEnd('2026-02', 30)).toBe('2026-02-27');
    expect(periodStart('2026-03', 31)).toBe('2026-02-28');
  });
  it('start day 25: label 2026-12 runs 25 Nov to 24 Dec', () => {
    expect([periodStart('2026-12', 25), periodEnd('2026-12', 25)]).toEqual([
      '2026-11-25',
      '2026-12-24',
    ]);
  });
  it('start day 1 is the calendar month', () => {
    expect([periodStart('2028-02', 1), periodEnd('2028-02', 1)]).toEqual([
      '2028-02-01',
      '2028-02-29',
    ]);
    expect(periodOf('2026-11-30', 1)).toBe('2026-11');
  });
  it('periodOf and periodsBetween', () => {
    expect(periodOf('2026-11-29', 31)).toBe('2026-11');
    expect(periodOf('2026-11-30', 31)).toBe('2026-12');
    expect(periodsBetween('2026-11-15', '2027-01-10', 31)).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
    ]);
    expect(periodsBetween('2026-11-15', '2026-11-01', 5)).toEqual([]);
    expect(daysInPeriod('2026-12', 31)).toBe(31);
  });
});

describe('periods: properties', () => {
  const day = fc
    .integer({ min: toDayNumber('2023-01-01'), max: toDayNumber('2032-12-31') })
    .map(fromDayNumber);
  const startDay = fc.integer({ min: 1, max: 31 });

  it('every day is in exactly one period, and periodOf is the inverse of start/end', () => {
    fc.assert(
      fc.property(day, startDay, (x, s) => {
        const m = periodOf(x, s);
        expect(periodStart(m, s) <= x && x <= periodEnd(m, s)).toBe(true);
        // No neighbouring period contains it.
        expect(periodEnd(addMonths(m, -1), s) < x).toBe(true);
        expect(periodStart(addMonths(m, 1), s) > x).toBe(true);
      }),
    );
  });

  it('periodOf(start) == M == periodOf(end), for every start day', () => {
    for (const s of startDays)
      for (let i = 0; i < 12 * 8; i++) {
        const m = addMonths('2023-01', i);
        expect(periodOf(periodStart(m, s), s)).toBe(m);
        expect(periodOf(periodEnd(m, s), s)).toBe(m);
      }
  });

  it('periods are consecutive, without gap or overlap, across leap years and short months', () => {
    for (const s of startDays)
      for (let i = 0; i < 12 * 9; i++) {
        const m = addMonths('2023-01', i);
        expect(periodStart(addMonths(m, 1), s)).toBe(addDays(periodEnd(m, s), 1));
        expect(diffDays(periodStart(m, s), periodEnd(m, s))).toBeGreaterThanOrEqual(0);
        expect(daysInPeriod(m, s)).toBeGreaterThanOrEqual(27);
        expect(daysInPeriod(m, s)).toBeLessThanOrEqual(32);
      }
  });

  it('start day 1 equals the calendar month', () => {
    fc.assert(
      fc.property(day, (x) => {
        const m = monthOf(x);
        expect(periodOf(x, 1)).toBe(m);
        expect(periodStart(m, 1)).toBe(startOfMonth(m));
        expect(periodEnd(m, 1)).toBe(endOfMonth(m));
      }),
    );
  });

  it('the label is the calendar month in which the period ends', () => {
    fc.assert(
      fc.property(day, startDay, (x, s) => {
        const m = periodOf(x, s);
        expect(monthOf(periodEnd(m, s))).toBe(m);
      }),
    );
  });

  it('periodsBetween lists consecutive labels covering the range', () => {
    fc.assert(
      fc.property(day, fc.integer({ min: 0, max: 800 }), startDay, (a, n, s) => {
        const b = addDays(a, n);
        const labels = periodsBetween(a, b, s);
        expect(labels[0]).toBe(periodOf(a, s));
        expect(labels.at(-1)).toBe(periodOf(b, s));
        labels.slice(1).forEach((l, i) => expect(l).toBe(addMonths(labels[i]!, 1)));
      }),
    );
  });
});
