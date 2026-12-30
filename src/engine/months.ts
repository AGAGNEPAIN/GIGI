import { addDays, addMonths, monthOf, type Day, type Month } from './dates';
import { periodEnd, periodOf, periodStart } from './periods';
import { balanceAt } from './projection';
import { aheadAt, arrivalOf, asOf, flowBetween, plannedDates, varies } from './recurrence';
import type { BudgetData, Income } from './types';

/**
 * The days a budget month really goes from and to.
 *
 * Which month an operation counts in never changes: it is the period (see `periods.ts`) of its planned date, so that
 * every month holds one pay and one of each monthly charge. When the budget starts its months with the pay
 * (`startsWithPay`), only the border between two months moves: a month starts on the day its pay really arrives, and
 * the one before lasts until the eve.
 *
 * The functions that take a `today` see the budget as of that day (`asOf`): the month of a late pay has not started.
 */

/** The main income without a fixed day; undefined when there is none. */
export const varyingPay = (d: BudgetData): Income | undefined =>
  d.incomes.find((i) => i.type === 'base' && i.periodicity === 'monthly' && varies(i));

/** The pay whose arrival starts the months; undefined when they start on a fixed day. */
export const startingPay = (d: BudgetData): Income | undefined =>
  d.budget.startsWithPay ? varyingPay(d) : undefined;

/**
 * Keeps the fixed start day, which says in which month an operation counts, inside the days the pay can arrive on:
 * otherwise a pay would count in the month it ends. To call when the setting or the pay changes.
 */
export function alignMonthStart(d: BudgetData): BudgetData {
  const pay = startingPay(d);
  if (!pay) return d;
  const { periodStartDay: day } = d.budget;
  const [first, last] = [pay.earliestDay!, pay.dayOfMonth!];
  const inside = first <= last ? day >= first && day <= last : day >= first || day <= last;
  return inside ? d : { ...d, budget: { ...d.budget, periodStartDay: first } };
}

export interface MonthStart {
  date: Day;
  /** The pay has not arrived yet: `date` is its latest usual day. */
  estimated: boolean;
}

function startOf(seen: BudgetData, month: Month): MonthStart {
  const p = seen.budget.periodStartDay;
  const from = periodStart(month, p);
  const pay = startingPay(seen);
  const due = pay && plannedDates(pay, from, periodEnd(month, p))[0];
  if (!pay || due === undefined) return { date: from, estimated: false };
  const arrival = arrivalOf(seen, pay.id, monthOf(due));
  return arrival
    ? { date: arrival.date, estimated: arrival.expected ?? false }
    : { date: due, estimated: true };
}

/** The first day of a month. Without a word on its pay, a month that is over is taken to have started as planned. */
export function monthStart(d: BudgetData, month: Month, today: Day): MonthStart {
  const start = startOf(asOf(d, today), month);
  return start.date <= today ? { ...start, estimated: false } : start;
}

/** The month `day` is in; `seen` is the budget as of today. */
export function monthOn(seen: BudgetData, day: Day): Month {
  const month = periodOf(day, seen.budget.periodStartDay);
  if (!startingPay(seen)) return month;
  if (day < startOf(seen, month).date) return addMonths(month, -1);
  const next = addMonths(month, 1);
  return day >= startOf(seen, next).date ? next : month;
}

/** The month being lived. */
export const currentMonth = (d: BudgetData, today: Day): Month => monthOn(asOf(d, today), today);

/** The last day of a month: the eve of the next one. */
export const lastDayOf = (seen: BudgetData, month: Month): Day =>
  addDays(startOf(seen, addMonths(month, 1)).date, -1);

/**
 * What the bank balance on the last day of `month` holds of the months after it, less what it misses of this month:
 * a pay that arrived before or after its month, a charge that left between the planned end of the month and the real one.
 */
export function aheadOfMonth(seen: BudgetData, month: Month): number {
  const planned = periodEnd(month, seen.budget.periodStartDay);
  const last = lastDayOf(seen, month);
  const between =
    last >= planned
      ? flowBetween(seen, planned, last).net
      : 0 - flowBetween(seen, last, planned).net;
  return aheadAt(seen, planned) + between;
}

/** The balance a month ends with, once every operation is counted in the month it belongs to. */
export const monthEndBalance = (seen: BudgetData, month: Month): number =>
  balanceAt(seen, lastDayOf(seen, month)) - aheadOfMonth(seen, month);
