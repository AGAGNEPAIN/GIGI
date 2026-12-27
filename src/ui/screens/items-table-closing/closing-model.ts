import {
  addMonths,
  closeMonth,
  daysInPeriod,
  diffDays,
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

export type ClosingRowKind = 'opening' | 'income' | 'charge' | 'final';
export interface ClosingRow {
  key: 'opening' | 'income' | 'fixed' | 'variable' | 'savings' | 'untracked' | 'final';
  kind: ClosingRowKind;
  /** Signed minor units for display: incomes positive, charges negative. */
  planned: number;
  actual: number;
}

export interface ClosingView {
  month: Month;
  closed: boolean;
  rows: ClosingRow[];
  /** Untracked spending of the month per day, in minor units, rounded to the cent. */
  untrackedPerDay: number;
  planned: MonthSummary;
  actual: MonthSummary;
  /**
   * What the real amounts of the items change compared with the plan (negative: more was spent). Not the difference
   * between the final balances: a balance entered during the month already contains a part of it.
   */
  gap: number;
  /** The living envelope frozen when the month was closed with an envelope chosen; `over` when more was spent. */
  living?: { budget: number; spent: number; over: number };
}

/**
 * Days of the budget period that carry an untracked-spending estimate: the whole month, or the days after the checkpoint
 * when the latest checkpoint of the month lies inside it (before it, the balance is rebuilt backwards, without estimate).
 */
export function estimatedDays(data: BudgetData, month: Month): number {
  const p = data.budget.periodStartDay;
  const total = daysInPeriod(month, p);
  const end = periodEnd(month, p);
  const anchor = latestCheckpoint(data, end);
  if (!anchor) return 0;
  return periodOf(anchor.date, p) === month ? Math.max(0, diffDays(anchor.date, end)) : total;
}

/** Untracked spending of the month per estimated day, in minor units ("33 € par jour"). */
export function untrackedPerDay(data: BudgetData, month: Month, untracked: number): number {
  const days = estimatedDays(data, month);
  return days === 0 ? 0 : Math.round(untracked / days);
}

const itemsNet = (s: MonthSummary): number =>
  s.income - s.fixedCharges - s.variableSpending - s.savings;

/** Planned versus actual figures of a month, from the engine's month summary (frozen when the month is closed). */
export function closingView(data: BudgetData, month: Month): ClosingView {
  const { planned, actual } = monthSummary(data, month);
  const rows: ClosingRow[] = [
    { key: 'opening', kind: 'opening', planned: planned.opening, actual: actual.opening },
    { key: 'income', kind: 'income', planned: planned.income, actual: actual.income },
    { key: 'fixed', kind: 'charge', planned: -planned.fixedCharges, actual: -actual.fixedCharges },
    {
      key: 'variable',
      kind: 'charge',
      planned: -planned.variableSpending,
      actual: -actual.variableSpending,
    },
  ];
  if (planned.savings !== 0 || actual.savings !== 0)
    rows.push({
      key: 'savings',
      kind: 'charge',
      planned: -planned.savings,
      actual: -actual.savings,
    });
  rows.push(
    { key: 'untracked', kind: 'charge', planned: -planned.untracked, actual: -actual.untracked },
    {
      key: 'final',
      kind: 'final',
      planned: planned.closingBalance,
      actual: actual.closingBalance,
    },
  );
  const closed = isClosed(data, month);
  // A closed month keeps the days that carried the estimate when it was closed; older ones use the live estimate.
  const closedMonth = data.closedMonths.find((m) => m.month === month);
  const closedDays = closedMonth?.closedDays;
  const frozen = closedMonth?.living;
  return {
    month,
    closed,
    rows,
    untrackedPerDay:
      closed && closedDays !== undefined
        ? closedDays === 0
          ? 0
          : Math.round(actual.untracked / closedDays)
        : untrackedPerDay(data, month, actual.untracked),
    planned,
    actual,
    gap: itemsNet(actual) - itemsNet(planned),
    ...(frozen ? { living: { ...frozen, over: Math.max(0, frozen.spent - frozen.budget) } } : {}),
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
  return closeMonth(data, month, estimatedDays(data, month));
}

export function reopenMonthOf(data: BudgetData, month: Month): BudgetData {
  if (reopenBlock(data, month) !== undefined) return data;
  return reopenMonth(data, month);
}
