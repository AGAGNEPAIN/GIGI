import { periodOf, type CurvePoint, type Month } from '../../../engine';

/** The lowest projected balance of one budget month: what is left just before the next salary. */
export interface MonthLow extends CurvePoint {
  month: Month;
}

/**
 * The lowest balance of each budget month of the curve after the first one. The current month is left out: it is
 * already under way (its figures are on the tiles) and its balance would flatten the other bars.
 */
export function monthLows(points: CurvePoint[], startDay: number): MonthLow[] {
  const lows = new Map<Month, MonthLow>();
  for (const point of points) {
    const month = periodOf(point.date, startDay);
    const low = lows.get(month);
    if (!low || point.balance < low.balance) lows.set(month, { ...point, month });
  }
  return [...lows.values()].slice(1);
}

/** Index of the tightest month (the first one when several are equal); -1 without months. */
export function tightestIndex(balances: number[]): number {
  return balances.indexOf(Math.min(...balances));
}

/**
 * What the months do after the tightest one. `rising`: never down again, and up in the end. `falling`: the tightest
 * month is the last one, below the first.
 */
export function trendOf(balances: number[]): 'rising' | 'falling' | 'none' {
  const after = balances.slice(Math.max(0, tightestIndex(balances)));
  if (after.length === 1) return balances[0]! > after[0]! ? 'falling' : 'none';
  const neverDown = after.every((b, i) => i === 0 || b >= after[i - 1]!);
  return neverDown && after.at(-1)! > after[0]! ? 'rising' : 'none';
}
