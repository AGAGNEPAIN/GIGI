import {
  addMonths,
  endOfMonth,
  latestCheckpoint,
  monthOf,
  project,
  type BudgetData,
  type CurvePoint,
  type Day,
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

/** Day-by-day projection from `horizonStart` to the end of the `months`-th month (the current month counts). */
export function horizonCurve(d: BudgetData, today: Day, months = 12): CurvePoint[] {
  const start = horizonStart(d, today);
  if (start === undefined) return [];
  const until = endOfMonth(addMonths(monthOf(start), months - 1));
  return project(d, until).filter((p) => p.date >= start);
}
