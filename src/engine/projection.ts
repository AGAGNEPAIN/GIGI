import { sortCheckpoints } from './checkpoints';
import { diffDays, type Day } from './dates';
import { periodEnd } from './periods';
import { aheadAt, flowBetween } from './recurrence';
import type { BudgetData, Checkpoint } from './types';

/** Latest checkpoint overall, or the latest one on or before `day`. */
export function latestCheckpoint(d: BudgetData, day?: Day): Checkpoint | undefined {
  const cps = sortCheckpoints(d.checkpoints);
  return (day === undefined ? cps : cps.filter((p) => p.date <= day)).at(-1);
}

/** Expected balance at d2 starting from (d1, b1), with the dated operations only. */
export function expectedBalance(d: BudgetData, d1: Day, b1: number, d2: Day): number {
  return b1 + flowBetween(d, d1, d2).net;
}

/** A balance known for sure: entered by the user, or frozen by a closed month. */
export interface KnownBalance {
  date: Day;
  amount: number;
}

/** The latest known balance on or before `day` (overall without `day`). */
export function knownBalance(d: BudgetData, day?: Day): KnownBalance | undefined {
  const last = latestCheckpoint(d, day);
  if (!last) return undefined;
  const closed = d.closedMonths
    .map((m) => {
      const date = periodEnd(m.month, d.budget.periodStartDay);
      return { date, amount: m.actual.closingBalance + aheadAt(d, date) };
    })
    .filter((m) => m.date > last.date && (day === undefined || m.date <= day))
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .at(-1);
  return closed ?? { date: last.date, amount: last.amount };
}

/**
 * The balance on `day`, the last one of a budget month, once every operation is counted in the month it belongs to: a
 * pay that arrived a few days before its month is taken out, one that is a few days late is put in.
 */
export const monthEndBalance = (d: BudgetData, day: Day): number =>
  balanceAt(d, day) - aheadAt(d, day);

/**
 * Balance at day t. Between two entered balances, what no dated operation explains (the day-to-day spending) is spread
 * evenly over the days. After the last balance only the dated operations count; before the first one they are undone.
 */
export function balanceAt(d: BudgetData, t: Day): number {
  const known = knownBalance(d, t);
  if (known) {
    const { date, amount } = known;
    const expected = expectedBalance(d, date, amount, t);
    const next = sortCheckpoints(d.checkpoints).find((c) => c.date > t);
    if (!next) return expected;
    const unexplained = expectedBalance(d, date, amount, next.date) - next.amount;
    return expected - Math.round((unexplained * diffDays(date, t)) / diffDays(date, next.date));
  }
  const closed = d.closedMonths.find((m) => periodEnd(m.month, d.budget.periodStartDay) === t);
  if (closed) return closed.actual.closingBalance + aheadAt(d, t);
  const oldest = sortCheckpoints(d.checkpoints)[0];
  if (!oldest) return 0;
  return oldest.amount - flowBetween(d, t, oldest.date).net;
}
