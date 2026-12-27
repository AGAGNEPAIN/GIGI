import { addMonths, monthIndex, type Day, type Month } from './dates';
import { periodEnd, periodOf, periodStart } from './periods';
import { periodLiving } from './envelope';
import { balanceAt, latestCheckpoint } from './projection';
import { occurrencesBetween } from './recurrence';
import { withAdjustedSavings } from './savings';
import type { BudgetData, MonthLine, MonthSummary, Occurrence } from './types';
import { effectiveItems } from './variants';

export type MonthStatus = 'closed' | 'actual' | 'current' | 'planned';

/** First and last day of the budget period labelled `month`. */
function window(d: BudgetData, month: Month): [Day, Day] {
  const p = d.budget.periodStartDay;
  return [periodStart(month, p), periodEnd(month, p)];
}

function monthLines(d: BudgetData, month: Month): MonthLine[] {
  const items = new Map(effectiveItems(d).map((p) => [p.id, p]));
  const incomes = new Map(d.incomes.map((r) => [r.id, r]));
  const acc = new Map<string, MonthLine>();
  for (const o of occurrencesBetween(d, ...window(d, month))) {
    const income = o.nature === 'income';
    const reimbursement = o.nature === 'reimbursement';
    const id = reimbursement ? `reimbursement:${o.itemId}` : o.itemId;
    const label = income
      ? (incomes.get(o.itemId)?.label ?? o.itemId)
      : (items.get(o.itemId)?.label ?? o.itemId);
    const block: MonthLine['block'] =
      income || reimbursement
        ? 'income'
        : items.get(o.itemId)?.type === 'variable'
          ? 'variable'
          : 'fixed';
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

function actualLines(d: BudgetData, month: Month): MonthLine[] {
  return monthLines(d, month).map((l) => {
    // The occurrences of a dated item already carry its real amount, on the date it really applied.
    if (l.block === 'fixed') return l;
    const o = d.actuals.find((x) => x.itemId === l.id && x.month === month);
    return o ? { ...l, amount: o.amount } : l;
  });
}

function totals(occ: Occurrence[], types: Map<string, string>) {
  let income = 0;
  let fixedCharges = 0;
  let variableSpending = 0;
  let savings = 0;
  for (const o of occ) {
    if (o.nature === 'income' || o.nature === 'reimbursement') income += o.amount;
    else if (o.nature === 'savings') savings += o.amount;
    else if (types.get(o.itemId) === 'variable') variableSpending += o.amount;
    else fixedCharges += o.amount;
  }
  return { income, fixedCharges, variableSpending, savings };
}

/** Summary of a month; the real amounts of `d` count, except in `variableSpending` (see `variableDelta`). */
function summaryOf(d: BudgetData, month: Month, variableDelta = 0): MonthSummary {
  const types = new Map(effectiveItems(d).map((p) => [p.id, p.type as string]));
  const t = totals(occurrencesBetween(d, ...window(d, month)), types);
  t.variableSpending += variableDelta;
  const opening = balanceAt(d, periodEnd(addMonths(month, -1), d.budget.periodStartDay));
  const closingBalance = balanceAt(d, periodEnd(month, d.budget.periodStartDay));
  const leftToLive = opening + t.income - t.fixedCharges - t.variableSpending - t.savings;
  return {
    month,
    opening,
    ...t,
    untracked: leftToLive - closingBalance,
    closingBalance,
    leftToLive,
  };
}

/** How much more the real amounts of the variable items of a month are than their budgets. */
function variableDelta(d: BudgetData, month: Month): number {
  const variable = new Set(
    effectiveItems(d)
      .filter((p) => p.type === 'variable')
      .map((p) => p.id),
  );
  const plannedByItem = new Map<string, number>();
  for (const o of occurrencesBetween(d, ...window(d, month)))
    if (o.nature === 'expense' && variable.has(o.itemId))
      plannedByItem.set(o.itemId, (plannedByItem.get(o.itemId) ?? 0) + o.amount);
  return d.actuals
    .filter((x) => x.month === month && plannedByItem.has(x.itemId))
    .reduce((sum, x) => sum + x.amount - plannedByItem.get(x.itemId)!, 0);
}

/**
 * Planned and actual summary of a month. Actual = planned unless real amounts were entered on items. The balances take
 * the real amounts into account, so a month always starts with what the month before ended with; a real amount dated
 * before a known balance changes the untracked spending, not that balance. A closed month returns its frozen values.
 */
export function monthSummary(
  data: BudgetData,
  month: Month,
): { planned: MonthSummary; actual: MonthSummary } {
  const end = window(data, month)[1];
  const d = withAdjustedSavings(data, end);
  const closed = d.closedMonths.find((m) => m.month === month);
  if (closed) return { planned: closed.planned, actual: closed.actual };
  const actual = summaryOf(d, month, variableDelta(d, month));
  if (!d.actuals.some((x) => x.month === month)) return { planned: actual, actual };
  const without = { ...data, actuals: data.actuals.filter((x) => x.month !== month) };
  return { planned: summaryOf(withAdjustedSavings(without, end), month), actual };
}

/**
 * Freezes a month. `closedDays` records how many days carried the untracked estimate at closing time; `living` freezes
 * the envelope and what was spent in it when an envelope was chosen.
 */
export function closeMonth(d: BudgetData, month: Month, closedDays?: number): BudgetData {
  if (d.closedMonths.some((m) => m.month === month))
    throw new Error(`Month ${month} is already closed`);
  const s = monthSummary(d, month);
  const living = periodLiving(d, month);
  return {
    ...d,
    closedMonths: [
      ...d.closedMonths,
      {
        month,
        planned: s.planned,
        actual: s.actual,
        lines: actualLines(withAdjustedSavings(d, window(d, month)[1]), month),
        ...(closedDays === undefined ? {} : { closedDays }),
        ...(living === undefined ? {} : { living }),
      },
    ],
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
export function monthlyTable(data: BudgetData, from: Month, count: number): MonthlyTable {
  // Adjusted once for the whole window: the summaries below then find nothing left to adjust.
  const d = withAdjustedSavings(data, window(data, addMonths(from, count - 1))[1]);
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
    for (const l of closed ? closed.lines : actualLines(d, m)) {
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
