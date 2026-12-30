import {
  addMonths,
  closeMonth,
  latestCheckpoint,
  periodEnd,
  periodOf,
  monthSummary,
  reopenMonth,
  type BudgetData,
  type Day,
  type Month,
  type MonthSummary,
} from '../../../engine';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export const isValidMonth = (m: string | undefined): m is Month => m !== undefined && MONTH.test(m);

/** The budget period offered for closing by default: the one before the period that contains today. */
export const defaultClosingMonth = (today: Day, periodStartDay = 1): Month =>
  addMonths(periodOf(today, periodStartDay), -1);

export const isClosed = (data: BudgetData, month: Month): boolean =>
  data.closedMonths.some((m) => m.month === month);

export interface ClosingRow {
  key: 'opening' | 'income' | 'fixed' | 'savings' | 'living' | 'daily' | 'final';
  /** Signed minor units for display: incomes positive, charges negative. */
  actual: number;
  /** Absent for what cannot be planned: the day-to-day spending and the balance it leaves. */
  planned?: number;
}

export interface ClosingView {
  month: Month;
  closed: boolean;
  rows: ClosingRow[];
  planned: MonthSummary;
  actual: MonthSummary;
  /** What was left to live on, and what of it was really spent day to day (unknown without a later balance). */
  living: number;
  daily?: number;
  /** What the real amounts of the items change compared with the plan (negative: more was spent). */
  gap: number;
}

const itemsNet = (s: MonthSummary): number => s.income - s.fixedCharges - s.savings;

/** Planned versus actual figures of a month, from the engine's month summary (frozen when the month is closed). */
export function closingView(data: BudgetData, month: Month): ClosingView {
  const { planned, actual } = monthSummary(data, month);
  const closed = isClosed(data, month);
  const living = (s: MonthSummary) => s.opening + itemsNet(s);
  // Older closed months counted a part of the day-to-day spending in their variable items.
  const spent = actual.untracked + actual.variableSpending;
  const last = latestCheckpoint(data);
  const frozen = data.closedMonths.find((m) => m.month === month);
  // A balance in the middle of the month only tells a part of it. Older versions froze an estimate of the rest.
  const estimated = frozen?.closedDays !== undefined || actual.variableSpending !== 0;
  const known =
    estimated || (last !== undefined && last.date >= periodEnd(month, data.budget.periodStartDay));
  const rows: ClosingRow[] = [
    { key: 'opening', planned: planned.opening, actual: actual.opening },
    { key: 'income', planned: planned.income, actual: actual.income },
    { key: 'fixed', planned: -planned.fixedCharges, actual: -actual.fixedCharges },
  ];
  if (planned.savings !== 0 || actual.savings !== 0)
    rows.push({ key: 'savings', planned: -planned.savings, actual: -actual.savings });
  rows.push({ key: 'living', planned: living(planned), actual: living(actual) });
  if (known)
    rows.push({ key: 'daily', actual: -spent }, { key: 'final', actual: actual.closingBalance });
  return {
    month,
    closed,
    rows,
    planned,
    actual,
    living: living(actual),
    ...(known ? { daily: spent } : {}),
    gap: itemsNet(actual) - itemsNet(planned),
  };
}

export type ClosingBlock =
  { reason: 'beforeStart' } | { reason: 'tooEarly' } | { reason: 'previousOpen'; month: Month };

/**
 * Why a month cannot be closed (undefined when it can): it must lie between the start of the budget and the month
 * before the current one, and the month before it must already be closed (when that month has data: not before the first checkpoint).
 */
export function closingBlock(data: BudgetData, month: Month, today: Day): ClosingBlock | undefined {
  if (month < data.budget.startMonth) return { reason: 'beforeStart' };
  if (month > defaultClosingMonth(today, data.budget.periodStartDay)) return { reason: 'tooEarly' };
  // The chain of closings starts with the first month that has data: the budget's start, or its first checkpoint.
  const first = data.checkpoints.map((c) => periodOf(c.date, data.budget.periodStartDay)).sort()[0];
  const chainStart =
    first !== undefined && first > data.budget.startMonth ? first : data.budget.startMonth;
  const previous = addMonths(month, -1);
  if (previous >= chainStart && !isClosed(data, previous))
    return { reason: 'previousOpen', month: previous };
  return undefined;
}

/** The latest closed month after `month` (it must be reopened first), or undefined when `month` can be reopened. */
export function reopenBlock(data: BudgetData, month: Month): Month | undefined {
  return data.closedMonths
    .map((m) => m.month)
    .filter((m) => m > month)
    .sort()
    .at(-1);
}

/** Closes the month (the planned and actual figures are frozen). Closing a closed month changes nothing. */
export function closeMonthOf(data: BudgetData, month: Month, today?: Day): BudgetData {
  if (isClosed(data, month)) return data;
  if (today !== undefined && closingBlock(data, month, today)) return data;
  return closeMonth(data, month, today);
}

export function reopenMonthOf(data: BudgetData, month: Month): BudgetData {
  if (reopenBlock(data, month) !== undefined) return data;
  return reopenMonth(data, month);
}
