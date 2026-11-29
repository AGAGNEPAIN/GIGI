import {
  addDays,
  addMonths,
  clampedDay,
  diffDays,
  endOfMonth,
  monthIndex,
  monthOf,
  type Day,
  type Month,
} from './dates';

/**
 * Budget periods. A period is identified by a `Month` label; `startDay` (1..31) is the "month start day" of the budget.
 * - B(M) is day `startDay` of calendar month M, clamped to the month's last day.
 * - startDay == 1: the period labelled M is calendar month M.
 * - startDay > 1: the period labelled M ends the day before B(M) and starts on B(M-1), so the label is the calendar
 *   month in which the period ends.
 * Periods partition the timeline: every day belongs to exactly one period.
 */
export function periodEnd(month: Month, startDay: number): Day {
  return startDay <= 1 ? endOfMonth(month) : addDays(clampedDay(month, startDay), -1);
}

export function periodStart(month: Month, startDay: number): Day {
  return addDays(periodEnd(addMonths(month, -1), startDay), 1);
}

/** Label of the period containing `day`. */
export function periodOf(day: Day, startDay: number): Month {
  const m = monthOf(day);
  return startDay <= 1 || day <= periodEnd(m, startDay) ? m : addMonths(m, 1);
}

/** Labels of the periods overlapping [from, to], in order (empty when `from` is after `to`). */
export function periodsBetween(from: Day, to: Day, startDay: number): Month[] {
  if (from > to) return [];
  const first = periodOf(from, startDay);
  const count = monthIndex(periodOf(to, startDay)) - monthIndex(first);
  return Array.from({ length: count + 1 }, (_, i) => addMonths(first, i));
}

/** Number of days of the period labelled `month`. */
export function daysInPeriod(month: Month, startDay: number): number {
  return diffDays(periodStart(month, startDay), periodEnd(month, startDay)) + 1;
}

/** Dates inside the period labelled `month` on which day-of-month `day` falls (clamped); a 31-day period can hold two. */
export function datesInPeriod(month: Month, day: number, startDay: number): Day[] {
  const first = periodStart(month, startDay);
  const last = periodEnd(month, startDay);
  const candidates = new Set([monthOf(first), monthOf(last)]);
  return [...candidates]
    .map((m) => clampedDay(m, day))
    .filter((x) => x >= first && x <= last)
    .sort();
}
