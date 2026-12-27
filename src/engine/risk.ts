import { addDays, diffDays, type Day } from './dates';
import { periodEnd, periodOf } from './periods';
import { chosenEnvelope, projectionRate, untrackedBetween } from './envelope';
import { balanceAt, curve, latestCheckpoint, lowPoint, type CurvePoint } from './projection';
import { occurrencesBetween } from './recurrence';
import { withAdjustedSavings } from './savings';
import type { BudgetData, Scenario } from './types';
import { applyScenario, effectiveItems } from './variants';

export interface Upcoming {
  date: Day;
  itemId: string;
  label: string;
  /** Negative: money out. */
  amount: number;
}

export interface TodayView {
  /** Balance on the last day of the budget period containing today (the day before the next period starts). */
  endOfMonth: CurvePoint;
  /** Low point between now and the next income. */
  lowPoint: CurvePoint;
  nextIncome?: Day;
  /** Room above the safety minimum, per day, until the next income (>= 0, rounded down). */
  roomPerDay: number;
  dailyRate: number;
  upcoming: Upcoming[];
}

export function todayView(d: BudgetData, requested: Day, count = 5): TodayView | undefined {
  const anchor = latestCheckpoint(d);
  if (!anchor) return undefined;
  // Occurrences dated up to the checkpoint day are already in the entered balance.
  const date = requested > anchor.date ? requested : anchor.date;
  const c = curve(d, 13).filter((p) => p.date >= date);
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
    // Nothing to set aside that month: not a payment to come.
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
    dailyRate:
      chosenEnvelope(d) !== undefined
        ? Math.round(untrackedBetween(d, date, addDays(date, days)) / days)
        : Math.round(projectionRate(d, date).rate),
    upcoming,
  };
}

/** Low point of each scenario over `months` months (the original budget is untouched). */
export function compareScenarios(
  d: BudgetData,
  scenarios: Scenario[],
  months = 12,
): { id: string; name: string; lowPoint?: CurvePoint }[] {
  return scenarios.map((s) => {
    const c = curve(applyScenario(d, s), months);
    return { id: s.id, name: s.name, lowPoint: c.length > 0 ? lowPoint(c) : undefined };
  });
}
