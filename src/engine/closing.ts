import { addMonths, monthIndex, type Day, type Month } from './dates';
import { periodEnd, periodOf, periodStart } from './periods';
import { periodLiving } from './envelope';
import { balanceAt, latestCheckpoint } from './projection';
import { occurrencesIn } from './recurrence';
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
  for (const o of occurrencesIn(d, ...window(d, month))) {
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

function planned(d: BudgetData, month: Month): MonthSummary {
  const types = new Map(effectiveItems(d).map((p) => [p.id, p.type as string]));
  const t = totals(occurrencesIn(d, ...window(d, month)), types);
  const opening = balanceAt(d, periodEnd(addMonths(month, -1), d.budget.periodStartDay));
  const closingBalance = balanceAt(d, periodEnd(month, d.budget.periodStartDay));
  const untracked =
    opening + t.income - t.fixedCharges - t.variableSpending - t.savings - closingBalance;
  return {
    month,
    opening,
    ...t,
    untracked,
    closingBalance,
    leftToLive: opening + t.income - t.fixedCharges - t.variableSpending - t.savings,
  };
}

/** Planned and actual summary of a month. Actual = planned unless real amounts were entered on items. A closed month returns its frozen values. */
export function monthSummary(
  d: BudgetData,
  month: Month,
): { planned: MonthSummary; actual: MonthSummary } {
  const closed = d.closedMonths.find((m) => m.month === month);
  if (closed) return { planned: closed.planned, actual: closed.actual };
  const p = planned(d, month);
  const types = new Map(effectiveItems(d).map((x) => [x.id, x.type as string]));
  const plannedByItem = new Map<string, number>();
  for (const o of occurrencesIn(d, ...window(d, month))) {
    if (o.nature === 'expense' || o.nature === 'savings')
      plannedByItem.set(o.itemId, (plannedByItem.get(o.itemId) ?? 0) + o.amount);
  }
  const actual: MonthSummary = { ...p };
  for (const o of d.actuals.filter((x) => x.month === month && plannedByItem.has(x.itemId))) {
    const delta = o.amount - plannedByItem.get(o.itemId)!;
    const t = types.get(o.itemId);
    if (t === 'variable') actual.variableSpending += delta;
    else if (t === 'savings') actual.savings += delta;
    else actual.fixedCharges += delta;
    actual.closingBalance -= delta;
    actual.leftToLive -= delta;
  }
  return { planned: p, actual };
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
        lines: actualLines(d, month),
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
