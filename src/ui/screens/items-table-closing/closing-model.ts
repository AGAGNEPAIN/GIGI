import {
  addMonths,
  closeMonth,
  dayOfMonthOf,
  daysInMonth,
  endOfMonth,
  latestCheckpoint,
  monthOf,
  monthSummary,
  reopenMonth,
  type BudgetData,
  type Day,
  type Month,
  type MonthSummary,
} from '../../../engine';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export const isValidMonth = (m: string | undefined): m is Month => m !== undefined && MONTH.test(m);

/** The month offered for closing by default: the one before the current month. */
export const defaultClosingMonth = (today: Day): Month => addMonths(monthOf(today), -1);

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
  /** Closing balance of the actual column minus the planned one. */
  gap: number;
}

/**
 * Days of the month that carry an untracked-spending estimate: the whole month, or the days after the checkpoint
 * when the latest checkpoint of the month lies inside it (before it, the balance is rebuilt backwards, without estimate).
 */
export function estimatedDays(data: BudgetData, month: Month): number {
  const total = daysInMonth(Number(month.slice(0, 4)), Number(month.slice(5, 7)));
  const anchor = latestCheckpoint(data, endOfMonth(month));
  if (!anchor) return 0;
  return monthOf(anchor.date) === month ? Math.max(0, total - dayOfMonthOf(anchor.date)) : total;
}

/** Untracked spending of the month per estimated day, in minor units ("33 € par jour"). */
export function untrackedPerDay(data: BudgetData, month: Month, untracked: number): number {
  const days = estimatedDays(data, month);
  return days === 0 ? 0 : Math.round(untracked / days);
}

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
  return {
    month,
    closed: isClosed(data, month),
    rows,
    untrackedPerDay: untrackedPerDay(data, month, actual.untracked),
    planned,
    actual,
    gap: actual.closingBalance - planned.closingBalance,
  };
}

/** Closes the month (the planned and actual figures are frozen). Closing a closed month changes nothing. */
export function closeMonthOf(data: BudgetData, month: Month): BudgetData {
  return isClosed(data, month) ? data : closeMonth(data, month);
}

export function reopenMonthOf(data: BudgetData, month: Month): BudgetData {
  return reopenMonth(data, month);
}
