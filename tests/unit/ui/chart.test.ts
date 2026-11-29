import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { areaPath, layoutChart, linePath, lowestIndex } from '../../../src/ui/chart';

const opts = { width: 330, height: 100 };

describe('chart layout', () => {
  it('puts higher balances higher up (smaller y) and keeps zero inside the drawing', () => {
    const l = layoutChart([[100, 500, 300]], opts);
    expect(l.y(500)).toBeLessThan(l.y(100));
    expect(l.y(100)).toBeLessThan(l.zeroY);
    expect(l.zeroY).toBeLessThanOrEqual(opts.height);
    expect(l.hasNegative).toBe(false);
  });
  it('a negative value goes below the zero line, and the domain includes it', () => {
    const l = layoutChart([[100, -280, 300]], opts);
    expect(l.hasNegative).toBe(true);
    expect(l.y(-280)).toBeGreaterThan(l.zeroY);
    expect(l.y(-280)).toBeLessThanOrEqual(opts.height);
    expect(l.y(300)).toBeGreaterThanOrEqual(0);
  });
  it('shares one scale between series so they can be compared', () => {
    const l = layoutChart(
      [
        [100, 200],
        [50, -100],
      ],
      opts,
    );
    expect(l.y(-100)).toBeGreaterThan(l.y(200));
  });
  it('spreads x evenly from 0 to the width, and copes with a single point or flat data', () => {
    const l = layoutChart([[1, 2, 3]], opts);
    expect([l.x(0, 3), l.x(1, 3), l.x(2, 3)]).toEqual([0, 165, 330]);
    expect(layoutChart([[5]], opts).x(0, 1)).toBe(0);
    const flat = layoutChart([[0, 0, 0]], opts);
    expect(Number.isFinite(flat.y(0))).toBe(true);
  });
  it('builds paths with one segment per point and a closed area', () => {
    const v = [100, 500, 300];
    const l = layoutChart([v], opts);
    expect(linePath(v, l).match(/[ML]/g)).toHaveLength(3);
    expect(linePath(v, l).startsWith('M0,')).toBe(true);
    expect(areaPath(v, l).endsWith('Z')).toBe(true);
    expect(areaPath([], l)).toBe('');
  });
  it('ignores non-finite values instead of producing NaN paths', () => {
    const v = [100, NaN, 300, Infinity, 50];
    const l = layoutChart([v], opts);
    const path = linePath(v, l);
    expect(path).not.toMatch(/NaN|Infinity/);
    expect(path.match(/M/g)).toHaveLength(3);
    expect(areaPath(v, l)).toBe('');
    expect(Number.isFinite(l.y(100))).toBe(true);
  });
  it('copes with empty series, empty data and a tiny height', () => {
    expect(linePath([], layoutChart([[]], opts))).toBe('');
    const tiny = layoutChart([[1, 2]], { width: 100, height: 5 });
    expect(Number.isFinite(tiny.y(2))).toBe(true);
    expect(lowestIndex([])).toBe(0);
    expect(lowestIndex([NaN, 4, 2])).toBe(2);
  });
  it('insets the first and last x so markers are not clipped', () => {
    const l = layoutChart([[1, 2, 3]], { ...opts, padX: 9 });
    expect([l.x(0, 3), l.x(2, 3)]).toEqual([9, 321]);
  });
  it('finds the lowest index (first on ties)', () => {
    expect(lowestIndex([5, 2, 9, 2])).toBe(1);
    expect(lowestIndex([3])).toBe(0);
  });
  it('property: every point stays inside the drawing area', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -1_000_000, max: 1_000_000 }), { minLength: 1, maxLength: 60 }),
        (values) => {
          const l = layoutChart([values], opts);
          for (const v of values) {
            expect(l.y(v)).toBeGreaterThanOrEqual(-0.001);
            expect(l.y(v)).toBeLessThanOrEqual(opts.height + 0.001);
          }
          expect(l.zeroY).toBeGreaterThanOrEqual(-0.001);
          expect(l.zeroY).toBeLessThanOrEqual(opts.height + 0.001);
        },
      ),
    );
  });
});
