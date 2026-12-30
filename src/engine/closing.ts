import { addMonths, monthIndex, type Day, type Month } from './dates';
import { periodEnd, periodOf, periodStart } from './periods';
import { latestCheckpoint, monthEndBalance } from './projection';
import { asOf, occurrencesOf } from './recurrence';
import type { BudgetData, MonthLine, MonthSummary } from './types';

export type MonthStatus = 'closed' | 'actual' | 'current' | 'planned';

/** First and last day of the budget period labelled `month`. */
function window(d: BudgetData, month: Month): [Day, Day] {
  const p = d.budget.periodStartDay;
  return [periodStart(month, p), periodEnd(month, p)];
}

function monthLines(d: BudgetData, month: Month): MonthLine[] {
  const items = new Map(d.items.map((p) => [p.id, p]));
  const incomes = new Map(d.incomes.map((r) => [r.id, r]));
  const acc = new Map<string, MonthLine>();
  for (const o of occurrencesOf(d, ...window(d, month))) {
    const income = o.nature === 'income';
    const reimbursement = o.nature === 'reimbursement';
    const id = reimbursement ? `reimbursement:${o.itemId}` : o.itemId;
    const label = income
      ? (incomes.get(o.itemId)?.label ?? o.itemId)
      : (items.get(o.itemId)?.label ?? o.itemId);
    const block: MonthLine['block'] = income || reimbursement ? 'income' : 'fixed';
    const line = acc.get(id) ?? {
      id,
      label: reimbursement ? `Reimbursement · ${label}` : label,
      block,
      amount: 0,
    };
    line.amount += o.amount;
    acc.set(id, line);
  }
  return [...acc.values()];
}

/** Summary of a month, with the real amounts of `d`. */
function summaryOf(d: BudgetData, month: Month): MonthSummary {
  const t = { income: 0, fixedCharges: 0, variableSpending: 0, savings: 0 };
  for (const o of occurrencesOf(d, ...window(d, month))) {
    if (o.nature === 'income' || o.nature === 'reimbursement') t.income += o.amount;
    else if (o.nature === 'savings') t.savings += o.amount;
    else t.fixedCharges += o.amount;
  }
  const opening = monthEndBalance(d, periodEnd(addMonths(month, -1), d.budget.periodStartDay));
  const closingBalance = monthEndBalance(d, periodEnd(month, d.budget.periodStartDay));
  const leftToLive = opening + t.income - t.fixedCharges - t.savings;
  return {
    month,
    opening,
    ...t,
    untracked: leftToLive - closingBalance,
    closingBalance,
    leftToLive,
  };
}

/**
 * Planned and actual summary of a month. Actual = planned unless real amounts were entered on items. The balances take
 * the real amounts into account, so a month always starts with what the month before ended with; a real amount dated
 * before a known balance changes the day-to-day spending, not that balance. A closed month returns its frozen values.
 */
export function monthSummary(
  d: BudgetData,
  month: Month,
): { planned: MonthSummary; actual: MonthSummary } {
  const closed = d.closedMonths.find((m) => m.month === month);
  if (closed) return { planned: closed.planned, actual: closed.actual };
  const actual = summaryOf(d, month);
  if (!d.actuals.some((x) => x.month === month)) return { planned: actual, actual };
  const without = { ...d, actuals: d.actuals.filter((x) => x.month !== month) };
  return { planned: summaryOf(without, month), actual };
}

/** Freezes a month. With `today`, an income that is late is not counted on (see `asOf`). */
export function closeMonth(d: BudgetData, month: Month, today?: Day): BudgetData {
  if (d.closedMonths.some((m) => m.month === month))
    throw new Error(`Month ${month} is already closed`);
  const seen = today === undefined ? d : asOf(d, today);
  const { planned, actual } = monthSummary(seen, month);
  return {
    ...d,
    closedMonths: [...d.closedMonths, { month, planned, actual, lines: monthLines(seen, month) }],
  };
}

export function reopenMonth(d: BudgetData, month: Month): BudgetData {
  return { ...d, closedMonths: d.closedMonths.filter((m) => m.month !== month) };
}

export interface TableLine {
  id: string;
  label: string;
  block: MonthLine['block'];
  values: number[];
}

export interface MonthlyTable {
  months: { month: Month; status: MonthStatus; summary: MonthSummary }[];
  lines: TableLine[];
}

/** Monthly table: items as rows, months as columns; status planned / current / actual / closed. */
export function monthlyTable(d: BudgetData, from: Month, count: number): MonthlyTable {
  const anchor = latestCheckpoint(d);
  const anchorMonth = anchor ? periodOf(anchor.date, d.budget.periodStartDay) : undefined;
  const months: MonthlyTable['months'] = [];
  const byKey = new Map<string, TableLine>();
  for (let i = 0; i < count; i++) {
    const m = addMonths(from, i);
    const closed = d.closedMonths.find((x) => x.month === m);
    const status: MonthStatus = closed
      ? 'closed'
      : anchorMonth === undefined || monthIndex(m) > monthIndex(anchorMonth)
        ? 'planned'
        : m === anchorMonth
          ? 'current'
          : 'actual';
    months.push({ month: m, status, summary: monthSummary(d, m).actual });
    for (const l of closed ? closed.lines : monthLines(d, m)) {
      const k = `${l.block}|${l.id}`;
      const row = byKey.get(k) ?? {
        id: l.id,
        label: l.label,
        block: l.block,
        values: Array<number>(count).fill(0),
      };
      row.values[i] = l.amount;
      byKey.set(k, row);
    }
  }
  return { months, lines: [...byKey.values()] };
}
