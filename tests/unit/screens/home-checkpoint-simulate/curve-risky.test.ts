import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { closeMonth, type BudgetData } from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import {
  clampCursor,
  indexAtPixel,
  stepCursor,
  curveModel,
  cursorIndex,
  parsePeriod,
  PERIODS,
  readCursor,
} from '../../../../src/ui/screens/home-checkpoint-simulate/curve-model';
import {
  riskyMonthModel,
  rowsTotal,
} from '../../../../src/ui/screens/home-checkpoint-simulate/risky-month-model';
import { overdraftBudget } from '../../../../src/ui/screens/home-checkpoint-simulate/seeds';

const OVERDRAFT_DAY = '2026-11-20';

describe('curve model', () => {
  it('reads the period from the query, 12 months by default', () => {
    expect(parsePeriod('24')).toBe(24);
    expect(parsePeriod('36')).toBe(36);
    expect(parsePeriod('6')).toBe(12);
    expect(parsePeriod(undefined)).toBe(12);
    expect(parsePeriod('abc')).toBe(12);
  });

  it('covers 12, 24 or 36 months from today', () => {
    const d = fictionalBudget();
    const lengths = PERIODS.map((p) => curveModel(d, '2026-11-28', p)!.points.length);
    expect(lengths[0]).toBe(338); // 28 Nov 2026 to 31 Oct 2027
    expect(lengths[1]! > lengths[0]!).toBe(true);
    expect(lengths[2]! > lengths[1]!).toBe(true);
    expect(curveModel(d, '2026-11-28', 36)!.points.at(-1)!.date).toBe('2029-10-31');
  });

  it('lists the risky months with their low point; a month below zero is "zero"', () => {
    const m = curveModel(overdraftBudget(), OVERDRAFT_DAY, 12)!;
    expect(m.risky).toEqual([
      { month: '2026-11', lowPoint: { date: '2026-11-30', balance: -57495 }, kind: 'zero' },
    ]);
    expect(m.lastBalance.date).toBe('2026-11-15');
  });

  it('a month between zero and the safety minimum is "threshold", not "below zero"', () => {
    const d = fictionalBudget();
    const safe: BudgetData = { ...d, budget: { ...d.budget, minBalance: 100000 } };
    const m = curveModel(safe, '2026-11-28', 12)!;
    expect(m.risky.length).toBeGreaterThan(0);
    expect(m.risky.every((r) => r.kind === 'threshold')).toBe(true);
    expect(m.risky.every((r) => r.lowPoint.balance >= 0 && r.lowPoint.balance < 100000)).toBe(true);
  });

  it('no risky month with the normal fiction data', () => {
    expect(curveModel(fictionalBudget(), '2026-11-28', 36)!.risky).toEqual([]);
  });

  it('the cursor opens on the lowest point', () => {
    const m = curveModel(fictionalBudget(), '2026-11-28', 12)!;
    expect(m.points[m.initialCursor]).toEqual({ date: '2026-12-27', balance: 77901 });
  });

  it('is empty without a balance', () => {
    expect(curveModel({ ...fictionalBudget(), checkpoints: [] }, '2026-11-28', 12)).toBeUndefined();
  });

  it('clamps the cursor inside the curve', () => {
    expect(clampCursor(-5, 10)).toBe(0);
    expect(clampCursor(99, 10)).toBe(9);
    expect(clampCursor(3.6, 10)).toBe(4);
    expect(clampCursor(Number.NaN, 10)).toBe(0);
    expect(clampCursor(4, 0)).toBe(0);
  });

  it('reads the balance under the cursor and flags a balance below zero', () => {
    const m = curveModel(overdraftBudget(), OVERDRAFT_DAY, 12)!;
    const low = readCursor(m.points, m.initialCursor);
    expect(low).toEqual({ date: '2026-11-30', balance: -57495, belowZero: true });
    expect(readCursor(m.points, m.points.length - 1).belowZero).toBe(false);
    expect(readCursor(m.points, 10_000)).toEqual(readCursor(m.points, m.points.length - 1));
  });

  it('keeps the cursor on the same day when the period changes', () => {
    const d = fictionalBudget();
    const short = curveModel(d, '2026-11-28', 12)!;
    const long = curveModel(d, '2026-11-28', 36)!;
    const day = short.points[200]!.date;
    expect(long.points[cursorIndex(long.points, day, 0)]!.date).toBe(day);
    // A day beyond a shorter curve falls back.
    const far = long.points[800]!.date;
    expect(cursorIndex(short.points, far, short.initialCursor)).toBe(short.initialCursor);
    expect(cursorIndex(short.points, undefined, 5)).toBe(5);
  });

  it('property: cursor always reads a point of the curve', () => {
    const m = curveModel(fictionalBudget(), '2026-11-28', 24)!;
    fc.assert(
      fc.property(fc.integer({ min: -100, max: 2000 }), (i) => {
        const r = readCursor(m.points, i);
        expect(m.points.some((p) => p.date === r.date && p.balance === r.balance)).toBe(true);
      }),
    );
  });
});

describe('risky month model', () => {
  it('explains the overdraft month: the lines add up to the lowest point', () => {
    const m = riskyMonthModel(overdraftBudget(), OVERDRAFT_DAY, '2026-11')!;
    expect(m.atRisk).toBe(true);
    expect(m.low).toEqual({ date: '2026-11-30', balance: -57495 });
    expect(m.rows).toEqual([
      { kind: 'balance', date: '2026-11-15', amount: 10000 },
      { kind: 'charges', amount: -17995 },
      { kind: 'untracked', days: 15, amount: -49500 },
    ]);
    expect(rowsTotal(m.rows)).toBe(m.low.balance);
    expect(m.nextIncome).toMatchObject({ date: '2026-12-01', label: 'Salaire' });
    expect(m.incomeGapDays).toBe(1);
    expect(m.untrackedPerDay).toBe(3300);
    expect(m.provision).toBe('active');
    expect(m.points[0]!.date).toBe(OVERDRAFT_DAY);
    expect(m.points.at(-1)!.date).toBe('2026-11-30');
    expect(m.points[m.lowIndex]).toEqual(m.low);
  });

  it('names a single income received before the low point', () => {
    const m = riskyMonthModel(fictionalBudget(), '2026-11-28', '2026-12')!;
    expect(m.atRisk).toBe(false);
    expect(m.rows).toContainEqual({
      kind: 'income',
      label: 'Salaire',
      date: '2026-11-28',
      amount: 240000,
    });
    expect(rowsTotal(m.rows)).toBe(m.low.balance);
  });

  it('groups several incomes into one line', () => {
    const m = riskyMonthModel(fictionalBudget(), '2026-11-28', '2027-06')!;
    const income = m.rows.find((r) => r.kind === 'income')!;
    expect(income).toMatchObject({ kind: 'income', amount: 240000 * 7 });
    expect('label' in income && income.label).toBeFalsy();
    expect(rowsTotal(m.rows)).toBe(m.low.balance);
  });

  it('property: the lines always add up to the lowest balance of the month', () => {
    const datasets = [fictionalBudget(), overdraftBudget()];
    fc.assert(
      fc.property(fc.constantFrom(...datasets), fc.integer({ min: 0, max: 11 }), (d, k) => {
        const month = `${2026 + Math.floor((10 + k) / 12)}-${String(((10 + k) % 12) + 1).padStart(2, '0')}`;
        const m = riskyMonthModel(d, '2026-11-20', month)!;
        expect(m).toBeDefined();
        expect(rowsTotal(m.rows)).toBe(m.low.balance);
        expect(m.rows.some((r) => r.kind === 'closed')).toBe(false);
      }),
    );
  });

  it('shows the difference a closed month makes instead of hiding it', () => {
    let d = fictionalBudget();
    d = closeMonth(d, '2026-11');
    d = {
      ...d,
      closedMonths: d.closedMonths.map((c) => ({
        ...c,
        actual: { ...c.actual, closingBalance: c.actual.closingBalance + 12345 },
      })),
    };
    const m = riskyMonthModel(d, '2026-11-28', '2026-12')!;
    expect(m.rows).toContainEqual({ kind: 'closed', amount: expect.any(Number) });
    expect(rowsTotal(m.rows)).toBe(m.low.balance);
  });

  it('is undefined for a month that is over, invalid or beyond 36 months', () => {
    const d = fictionalBudget();
    expect(riskyMonthModel(d, '2026-11-28', '2026-10')).toBeUndefined();
    expect(riskyMonthModel(d, '2026-11-28', 'nope')).toBeUndefined();
    expect(riskyMonthModel(d, '2026-11-28', '2026-13')).toBeUndefined();
    expect(riskyMonthModel(d, '2026-11-28', '2029-11')).toBeUndefined();
    expect(riskyMonthModel(d, '2026-11-28', '2029-10')).toBeDefined();
    expect(riskyMonthModel({ ...d, checkpoints: [] }, '2026-11-28', '2026-12')).toBeUndefined();
  });

  it('says when the provision is missing or disabled', () => {
    const d = fictionalBudget();
    const one: BudgetData = { ...d, checkpoints: [d.checkpoints[1]!] };
    expect(riskyMonthModel(one, '2026-11-28', '2026-12')!.provision).toBe('missing');
    const off: BudgetData = { ...d, budget: { ...d.budget, provisionEnabled: false } };
    expect(riskyMonthModel(off, '2026-11-28', '2026-12')!.provision).toBe('disabled');
  });
});

describe('reading the curve at a pixel', () => {
  it('the first point is at the left edge, the last at the right edge', () => {
    expect(indexAtPixel(0, 330, 365)).toBe(0);
    expect(indexAtPixel(330, 330, 365)).toBe(364);
    expect(indexAtPixel(165, 330, 365)).toBe(182);
  });
  it('positions outside the drawing give the first or the last point; bad input gives the first', () => {
    expect(indexAtPixel(-40, 330, 365)).toBe(0);
    expect(indexAtPixel(900, 330, 365)).toBe(364);
    expect(indexAtPixel(Number.NaN, 330, 365)).toBe(0);
    expect(indexAtPixel(10, 0, 365)).toBe(0);
    expect(indexAtPixel(10, 330, 1)).toBe(0);
    expect(indexAtPixel(10, 330, 0)).toBe(0);
  });
  it('is the nearest point, never beyond the curve, and never goes back when moving right', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 1100 }),
        fc.double({ min: -50, max: 500, noNaN: true }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        (count, px, dx) => {
          const width = 330;
          const i = indexAtPixel(px, width, count);
          const j = indexAtPixel(px + dx, width, count);
          const clamped = Math.min(width, Math.max(0, px));
          const nearestDistance = Math.abs((i / (count - 1)) * width - clamped);
          return i >= 0 && i < count && j >= i && nearestDistance <= width / (count - 1) / 2 + 1e-9;
        },
      ),
    );
  });
  it('the value at a pixel is the balance of that day', () => {
    const model = curveModel(fictionalBudget(), '2026-11-28', 12)!;
    const i = indexAtPixel(0, 330, model.points.length);
    expect(readCursor(model.points, i)).toMatchObject(model.points[0]!);
    const last = indexAtPixel(330, 330, model.points.length);
    expect(readCursor(model.points, last).date).toBe(model.points.at(-1)!.date);
  });
  it('arrow keys step by points and stop at the ends', () => {
    expect(stepCursor(5, 1, 10)).toBe(6);
    expect(stepCursor(0, -1, 10)).toBe(0);
    expect(stepCursor(9, 3, 10)).toBe(9);
  });
});
