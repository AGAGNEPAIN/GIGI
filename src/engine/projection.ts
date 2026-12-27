import { addMonths, type Day, type Month } from './dates';
import { periodEnd, periodOf } from './periods';
import { sortCheckpoints } from './untracked';
import { untrackedBetween } from './envelope';
import { flowBetween } from './recurrence';
import { latestCheckpoint, rawCurve, type Addition, type CurvePoint } from './raw-curve';
import { withAdjustedSavings } from './savings';
import type { BudgetData } from './types';

export { latestCheckpoint, type Addition, type CurvePoint } from './raw-curve';

/** Day-by-day curve from the latest checkpoint to `until` (§7.3 to §7.5); adjustable savings are lowered when needed. */
export function project(
  d: BudgetData,
  until: Day,
  opts: { withoutProvision?: boolean; additions?: Addition[] } = {},
): CurvePoint[] {
  return rawCurve(withAdjustedSavings(d, until), until, opts);
}

/** Balance at day t: projection from the latest checkpoint <= t (re-based on a closed month when one lies between), or backward reconstruction before the first checkpoint. */
export function balanceAt(data: BudgetData, t: Day): number {
  const d = withAdjustedSavings(data, t);
  const anchor = latestCheckpoint(d, t);
  if (anchor) {
    const raw = (x: Day) =>
      anchor.amount + flowBetween(d, anchor.date, x).net - untrackedBetween(d, anchor.date, x);
    const closed = d.closedMonths
      .map((m) => ({
        end: periodEnd(m.month, d.budget.periodStartDay),
        balance: m.actual.closingBalance,
      }))
      .filter((m) => m.end > anchor.date && m.end <= t)
      .sort((a, b) => (a.end < b.end ? -1 : 1))
      .at(-1);
    return closed ? closed.balance + raw(t) - raw(closed.end) : raw(t);
  }
  const closedBefore = d.closedMonths.find(
    (m) => periodEnd(m.month, d.budget.periodStartDay) === t,
  );
  if (closedBefore) return closedBefore.actual.closingBalance;
  const oldest = sortCheckpoints(d.checkpoints)[0];
  if (!oldest) return 0;
  return oldest.amount - flowBetween(d, t, oldest.date).net;
}

/** Curve over `months` budget periods (from the period of the latest checkpoint, inclusive, to the end of the last period). */
export function curve(d: BudgetData, months = 12): CurvePoint[] {
  const anchor = latestCheckpoint(d);
  if (!anchor) return [];
  return project(d, lastPeriodEnd(d, anchor.date, months));
}

export function lowPoint(c: CurvePoint[]): CurvePoint {
  if (c.length === 0) throw new RangeError('lowPoint: empty curve');
  let low = c[0]!;
  for (const p of c) if (p.balance < low.balance) low = p;
  return { date: low.date, balance: low.balance };
}

export interface RiskyMonth {
  month: Month;
  lowPoint: CurvePoint;
}

/** End of the `months`-th budget period counted from the one containing `day`. */
export function lastPeriodEnd(d: BudgetData, day: Day, months: number): Day {
  const p = d.budget.periodStartDay;
  return periodEnd(addMonths(periodOf(day, p), months - 1), p);
}

/** Budget periods in which the projected balance falls below the threshold (0 by default, or the safety minimum). */
export function riskyMonths(c: CurvePoint[], threshold: number, periodStartDay = 1): RiskyMonth[] {
  const byMonth = new Map<Month, CurvePoint>();
  for (const p of c) {
    const m = periodOf(p.date, periodStartDay);
    const low = byMonth.get(m);
    if (!low || p.balance < low.balance) byMonth.set(m, p);
  }
  return [...byMonth]
    .filter(([, p]) => p.balance < threshold)
    .map(([month, p]) => ({ month, lowPoint: { date: p.date, balance: p.balance } }));
}
