import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { Money } from '../../../src/engine';

describe('Money (Dinero spike)', () => {
  it('shares an odd amount 50/50 without losing a cent', () => {
    expect(
      Money.fromMinorUnits(10001)
        .allocate([50, 50])
        .map((p) => p.minorUnits),
    ).toEqual([5001, 5000]);
  });
  it('spreads 1,000.00 over 3 installments', () => {
    expect(
      Money.fromMinorUnits(100000)
        .allocate([1, 1, 1])
        .map((p) => p.minorUnits),
    ).toEqual([33334, 33333, 33333]);
  });
  it('formats in euros', () => {
    expect(Money.fromMinorUnits(-28000).format('fr-FR').replace(/\s/g, ' ')).toContain('280,00');
  });
  it('property: the parts add up to the total', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -10_000_000, max: 10_000_000 }),
        fc.integer({ min: 1, max: 36 }),
        (total, n) => {
          const parts = Money.fromMinorUnits(total).allocate(Array(n).fill(1));
          expect(parts.reduce((s, p) => s + p.minorUnits, 0)).toBe(total);
        },
      ),
    );
  });
});

describe('Money: guard rails', () => {
  it('rejects invalid ratios', () => {
    const m = Money.fromMinorUnits(100);
    expect(() => m.allocate([])).toThrow();
    expect(() => m.allocate([0, 0])).toThrow();
    expect(() => m.allocate([-1, 2])).toThrow();
    expect(() => m.allocate([1.5, 1])).toThrow();
    expect(() => m.allocate([NaN, 1])).toThrow();
  });
  it('rejects unsafe integers and overflow', () => {
    expect(() => Money.fromMinorUnits(2 ** 53)).toThrow();
    expect(() =>
      Money.fromMinorUnits(Number.MAX_SAFE_INTEGER).plus(Money.fromMinorUnits(1)),
    ).toThrow();
  });
  it('formats without floats, negatives and small amounts', () => {
    expect(Money.fromMinorUnits(5).format('en-US')).toBe('€0.05');
    expect(Money.fromMinorUnits(-28000).format('en-US')).toBe('-€280.00');
  });
});
