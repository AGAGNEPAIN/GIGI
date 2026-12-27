import {
  addDays,
  balanceAt,
  projectionRate,
  diffDays,
  effectiveItems,
  lastPeriodEnd,
  latestCheckpoint,
  lowPoint,
  occurrencesBetween,
  periodEnd,
  periodOf,
  project,
  todayView,
  withAdjustedSavings,
  type BudgetData,
  type CurvePoint,
  type Day,
  type TodayView,
} from '../../../engine';

/**
 * Where the forward-looking views start: today, or the last balance when that one is dated later.
 * Days between the last balance and today are in the past, so they never count as a low point or a risk.
 */
export function horizonStart(d: BudgetData, today: Day): Day | undefined {
  const anchor = latestCheckpoint(d);
  if (!anchor) return undefined;
  return today > anchor.date ? today : anchor.date;
}

/** Day-by-day projection from `horizonStart` to the end of the `months`-th budget period (the current period counts). */
export function horizonCurve(d: BudgetData, today: Day, months = 12): CurvePoint[] {
  const start = horizonStart(d, today);
  if (start === undefined) return [];
  const until = lastPeriodEnd(d, start, months);
  return project(d, until).filter((p) => p.date >= start);
}

/**
 * The engine's `todayView`, or, when the last balance is too old for the engine's 13-month curve (it then finds no
 * day to look at), the same figures computed over the horizon curve that starts today. Undefined only without a balance.
 */
export function todayViewOrHorizon(d: BudgetData, today: Day, count = 5): TodayView | undefined {
  const fromEngine = todayView(d, today, count);
  if (fromEngine) return fromEngine;
  const date = horizonStart(d, today);
  if (date === undefined) return undefined;
  const c = horizonCurve(d, today, 12);
  if (c.length === 0) return undefined;
  const horizon = c.at(-1)!.date;
  const occ = occurrencesBetween(withAdjustedSavings(d, horizon), addDays(date, 1), horizon);
  const nextIncome = occ
    .filter((o) => o.nature === 'income' && o.date !== undefined)
    .map((o) => o.date!)
    .sort()[0];
  const until = nextIncome ? addDays(nextIncome, -1) : horizon;
  const low = lowPoint(c.filter((p) => p.date <= until));
  const days = Math.max(1, diffDays(date, nextIncome ?? horizon));
  const labels = new Map(effectiveItems(d).map((p) => [p.id, p.label]));
  const upcoming = occ
    .filter((o) => (o.nature === 'expense' || o.nature === 'savings') && o.date !== undefined)
    .filter((o) => o.nature !== 'savings' || o.amount > 0)
    .sort((a, b) => (a.date! < b.date! ? -1 : 1))
    .slice(0, count)
    .map((o) => ({
      date: o.date!,
      itemId: o.itemId,
      label: labels.get(o.itemId) ?? o.itemId,
      amount: -o.amount,
    }));
  const p = d.budget.periodStartDay;
  const end = periodEnd(periodOf(date, p), p);
  return {
    endOfMonth: { date: end, balance: balanceAt(d, end) },
    lowPoint: low,
    nextIncome,
    roomPerDay: Math.max(0, Math.floor((low.balance - d.budget.minBalance) / days)),
    dailyRate: Math.round(projectionRate(d, date).rate),
    upcoming,
  };
}
