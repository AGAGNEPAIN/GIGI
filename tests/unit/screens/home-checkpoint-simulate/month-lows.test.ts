import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { homeView } from '../../../../src/ui/screens/home-checkpoint-simulate/home-model';
import { horizonCurve } from '../../../../src/ui/screens/home-checkpoint-simulate/horizon';
import {
  monthLows,
  tightestIndex,
  trendOf,
} from '../../../../src/ui/screens/home-checkpoint-simulate/month-lows';
import {
  fallingBudget,
  overdraftBudget,
} from '../../../../src/ui/screens/home-checkpoint-simulate/seeds';

const TODAY = '2026-11-28';

describe('monthLows', () => {
  it('gives the months after the current one, each at its lowest day', () => {
    const lows = homeView(fictionalBudget(), TODAY)!.months;
    expect(lows).toHaveLength(11);
    expect(lows[0]).toEqual({ month: '2026-12', date: '2026-12-27', balance: 77901 });
    expect(lows.at(-1)!.month).toBe('2027-10');
  });

  it('leaves the current month out, even when it is the lowest', () => {
    const lows = homeView(overdraftBudget(), '2026-11-20')!.months;
    expect(lows[0]).toMatchObject({ month: '2026-12', balance: 10705 });
    expect(lows.every((l) => l.balance > 0)).toBe(true);
  });

  it('never contradicts the lowest point of the home screen', () => {
    const v = homeView(fallingBudget(), TODAY)!;
    expect(v.months.at(-1)).toMatchObject(v.lowPoint);
  });

  it('follows the budget months', () => {
    const lows = monthLows(horizonCurve(fictionalBudget(), TODAY), 28);
    expect(lows[0]).toMatchObject({ month: '2027-01', date: '2027-01-27' });
  });

  it('is empty without a curve', () => {
    expect(monthLows([], 1)).toEqual([]);
  });
});

describe('tightestIndex and trendOf', () => {
  it.each([
    [[5, 6, 7], 0, 'rising'],
    [[9, 5, 6, 6], 1, 'rising'],
    [[5, 9, 6], 0, 'none'],
    [[9, 7, 5], 2, 'falling'],
    [[5, 5, 5], 0, 'none'],
    [[5], 0, 'none'],
    [[], -1, 'none'],
  ] as const)('%j', (balances, index, trend) => {
    expect(tightestIndex([...balances])).toBe(index);
    expect(trendOf([...balances])).toBe(trend);
  });
});
