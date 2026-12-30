import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import {
  buildTableView,
  clampWindowStart,
  parseFromParam,
  shiftWindowStart,
  windowBounds,
  windowStart,
  yearBands,
} from '../../../../src/ui/screens/items-table-closing/table-model';

const TODAY = '2026-11-28';
const CURRENT = '2026-11';
const START = '2026-01';

describe('parseFromParam', () => {
  it('accepts a real month only', () => {
    expect(parseFromParam('2026-03')).toBe('2026-03');
    for (const bad of [undefined, '', '2026-13', '2026-00', '2026-3', '26-03', '2026-03-01', 'abc'])
      expect(parseFromParam(bad)).toBeUndefined();
  });
});

describe('window bounds and clamp', () => {
  it('runs from the budget start to a year after the current month', () => {
    expect(windowBounds(START, CURRENT)).toEqual({ min: '2026-01', max: '2027-11' });
  });
  it('clamps below and above', () => {
    expect(clampWindowStart('2020-05', START, CURRENT)).toBe('2026-01');
    expect(clampWindowStart('2030-01', START, CURRENT)).toBe('2027-11');
    expect(clampWindowStart('2026-06', START, CURRENT)).toBe('2026-06');
  });
  it('a budget starting after the upper bound pins the window to its start', () => {
    expect(windowBounds('2029-01', CURRENT)).toEqual({ min: '2029-01', max: '2029-01' });
  });
  it('windowStart defaults to the current month and ignores invalid values', () => {
    expect(windowStart(undefined, START, CURRENT)).toBe('2026-11');
    expect(windowStart('nope', START, CURRENT)).toBe('2026-11');
    expect(windowStart('2025-01', START, CURRENT)).toBe('2026-01');
    expect(windowStart('2027-02', START, CURRENT)).toBe('2027-02');
  });
  it('shifts across a year boundary and stops at the limits', () => {
    expect(shiftWindowStart('2026-11', 6, START, CURRENT)).toBe('2027-05');
    expect(shiftWindowStart('2026-11', -6, START, CURRENT)).toBe('2026-05');
    expect(shiftWindowStart('2026-03', -6, START, CURRENT)).toBe('2026-01');
    expect(shiftWindowStart('2027-10', 6, START, CURRENT)).toBe('2027-11');
  });
});

describe('yearBands', () => {
  it('starts a band at the first column and at every January', () => {
    const months = ['2026-11', '2026-12', '2027-01', '2027-02', '2027-12', '2028-01'];
    expect(yearBands(months)).toEqual([
      { year: '2026', from: 0, span: 2 },
      { year: '2027', from: 2, span: 3 },
      { year: '2028', from: 5, span: 1 },
    ]);
  });
  it('a window inside one year has one band covering every column', () => {
    expect(yearBands(['2026-02', '2026-03'])).toEqual([{ year: '2026', from: 0, span: 2 }]);
    expect(yearBands([])).toEqual([]);
  });
});

describe('buildTableView with a window start', () => {
  const d = fictionalBudget();
  it('starts at the given month and keeps "En cours" on the month of today', () => {
    const v = buildTableView(d, TODAY, 12, '2026-09');
    expect(v.columns[0]!.month).toBe('2026-09');
    expect(v.columns.filter((c) => c.isToday).map((c) => c.month)).toEqual(['2026-11']);
  });
  it('without a start the window begins at the current month', () => {
    expect(buildTableView(d, TODAY).columns[0]!.month).toBe('2026-11');
  });
});
