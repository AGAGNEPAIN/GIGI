import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { chartDomain } from '../../../../src/ui/screens/home-checkpoint-simulate/curve-model';

const series = fc.array(fc.integer({ min: -2_000_000, max: 5_000_000 }), {
  minLength: 1,
  maxLength: 60,
});
const minimum = fc.integer({ min: 0, max: 1_000_000 });

describe('chart domain', () => {
  it('property: every value, so the low point too, is inside the domain', () => {
    fc.assert(
      fc.property(series, minimum, (values, minBalance) => {
        const d = chartDomain(values, minBalance);
        expect(d.min).toBeLessThan(d.max);
        for (const v of values) {
          expect(v).toBeGreaterThanOrEqual(d.min);
          expect(v).toBeLessThanOrEqual(d.max);
        }
      }),
    );
  });
  it('property: the zero line is in the domain exactly when the flag says so', () => {
    fc.assert(
      fc.property(series, minimum, (values, minBalance) => {
        const d = chartDomain(values, minBalance);
        expect(d.zero).toBe(d.min <= 0 && d.max >= 0);
      }),
    );
  });
  it('property: a curve that goes below zero always shows the zero line', () => {
    fc.assert(
      fc.property(series, minimum, (values, minBalance) => {
        fc.pre(Math.min(...values) < 0);
        expect(chartDomain(values, minBalance).zero).toBe(true);
      }),
    );
  });
  it('property: a curve far above zero (and above the minimum) has no zero line', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 300_000, max: 400_000 }), { minLength: 2, maxLength: 40 }),
        fc.integer({ min: 0, max: 50_000 }),
        (values, minBalance) => {
          const d = chartDomain(values, minBalance);
          expect(d.zero).toBe(false);
          expect(d.min).toBeGreaterThan(0);
        },
      ),
    );
  });
  it('property: a safety minimum next to the curve is inside the domain', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 100_000, max: 120_000 }), { minLength: 2, maxLength: 40 }),
        fc.integer({ min: 90_000, max: 99_999 }),
        (values, minBalance) => {
          const d = chartDomain(values, minBalance);
          expect(d.safety).toBe(true);
          expect(minBalance).toBeGreaterThanOrEqual(d.min);
          expect(minBalance).toBeLessThanOrEqual(d.max);
        },
      ),
    );
  });
  it('keeps zero when the curve gets close to it', () => {
    expect(chartDomain([50_000, 20_000, 60_000], 30_000).zero).toBe(true);
    expect(chartDomain([300_000, 310_000, 305_000], 30_000).zero).toBe(false);
  });
  it('a flat curve and an empty one still give a usable domain', () => {
    const flat = chartDomain([200_000, 200_000], 0);
    expect(flat.min).toBeLessThan(200_000);
    expect(flat.max).toBeGreaterThan(200_000);
    const none = chartDomain([], 0);
    expect(none.min).toBeLessThan(none.max);
  });
});
