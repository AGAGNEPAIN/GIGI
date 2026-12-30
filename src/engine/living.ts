import {
  addDays,
  addMonths,
  clampedDay,
  dayOfMonthOf,
  diffDays,
  endOfMonth,
  monthOf,
  type Day,
  type Month,
} from './dates';
import { earliestDate } from './pay';
import { periodEnd, periodOf, periodStart } from './periods';
import { latestCheckpoint, type KnownBalance } from './projection';
import { asOf, occurrencesBetween, occurrencesOf, signOf } from './recurrence';
import type { BudgetData, Nature, Occurrence } from './types';

/**
 * What is left to live on: the money the dated charges and the savings do not take. Day-to-day spending is never
 * estimated, and what is left of a month is never carried over to the next one: each month lives on its own income.
 *
 * The months after the next pay go from one pay to the next, whatever the day the budget month starts on. They are named
 * like budget months, after the month they end in.
 */

/** How many months are looked at after the current one. */
export const MONTHS_AHEAD = 12;
/** The next income is looked for within this many months. */
const INCOME_MONTHS = 13;

export interface Operation {
  itemId: string;
  label: string;
  date: Day;
  /** Signed: negative is money out. */
  amount: number;
  nature: Nature;
  /** To be paid any day now: its income arrived without it (`date` is then only a guess). */
  waits?: boolean;
  /** Said to have happened, with the income that arrived. */
  arrived?: boolean;
}

export interface Flows {
  /** Incomes. */
  income: number;
  /** Expenses, less the money expected back on shared ones (positive). */
  charges: number;
  savings: number;
}

export interface LivingNow extends Flows {
  /** The day the figures were asked for. */
  today: Day;
  /** Today, or the last balance when it is dated later. */
  from: Day;
  /** The last entered balance: the figures start from it. */
  balance: KnownBalance;
  /** The next pay; absent when no income is planned. */
  nextIncome?: Day;
  /** That pay has no fixed day and its latest date is reached: `nextIncome` is only the first day it can arrive on. */
  late: boolean;
  /**
   * The budget month being lived: the one of the eve of that pay, or of the first day it can arrive on when it has no
   * fixed day.
   */
  month: Month;
  /** The planned date of that pay: it says which month it opens. */
  nextDue?: Day;
  /** Day of the month of that pay: the months after it start on that day. */
  payDay: number;
  /** The figure holds until this day: the eve of the next pay, or the end of the months looked at. */
  until: Day;
  /** Days to live on `left`, at least 1. */
  days: number;
  /** What moves the balance down to its lowest point before the next pay, by date. */
  operations: Operation[];
  /** What comes after that point, before the next pay: it does not change what is left. */
  later: Operation[];
  /** `balance + income - charges - savings - minBalance`; negative when money is missing. */
  left: number;
}

/** The month from one pay to the next. */
export interface MonthLiving extends Flows {
  month: Month;
  operations: Operation[];
  /** `income - charges - savings`. */
  left: number;
}

function toOperations(d: BudgetData, occurrences: Occurrence[]): Operation[] {
  const labels = new Map([...d.items, ...d.incomes].map((x) => [x.id, x.label]));
  return occurrences
    .map((o) => ({
      itemId: o.itemId,
      label: labels.get(o.itemId) ?? o.itemId,
      date: o.date,
      amount: signOf(o.nature) * o.amount,
      nature: o.nature,
      ...(o.waits ? { waits: true } : {}),
      ...(o.arrived ? { arrived: true } : {}),
    }))
    .filter((o) => o.amount !== 0)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

function flowsOf(operations: Operation[]): Flows {
  const total = (...natures: Nature[]) =>
    operations.filter((o) => natures.includes(o.nature)).reduce((sum, o) => sum + o.amount, 0);
  return {
    income: total('income'),
    charges: 0 - total('expense', 'reimbursement'),
    savings: 0 - total('savings'),
  };
}

/**
 * The next pay after `day`: a main income, or another one worth at least half of it (a pay entered as a one-off).
 * Small incomes in between do not start a new month. Without a main income, any income counts.
 */
function nextPay(d: BudgetData, day: Day): Occurrence | undefined {
  const end = endOfMonth(addMonths(monthOf(day), INCOME_MONTHS));
  const incomes = occurrencesBetween(d, addDays(day, 1), end)
    // A pay that arrived is money to live on, even when the last balance did not hold it yet.
    .filter((o) => o.nature === 'income' && o.amount > 0 && !o.arrived)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const main = new Set(d.incomes.filter((i) => i.type === 'base').map((i) => i.id));
  const usual = incomes.filter((o) => main.has(o.itemId)).map((o) => o.amount);
  if (usual.length === 0) return incomes[0];
  const enough = Math.min(...usual) / 2;
  return incomes.find((o) => main.has(o.itemId) || o.amount >= enough);
}

/** The first day a pay can arrive on. */
function earliestPay(d: BudgetData, pay: Occurrence): Day {
  const income = d.incomes.find((i) => i.id === pay.itemId);
  return income ? earliestDate(income, pay.home ?? pay.date) : pay.date;
}

/** The day a pay is due: the 31st even in a month of 30 days. */
const payDayOf = (d: BudgetData, pay: Occurrence): number =>
  d.incomes.find((i) => i.id === pay.itemId)?.dayOfMonth ?? dayOfMonthOf(pay.date);

/** Lowest running total of `operations` over the days from `from` on, and its first day. */
function lowest(start: number, operations: { date: Day; amount: number }[], from: Day) {
  let total = start;
  for (const o of operations) if (o.date <= from) total += o.amount;
  let low = { date: from, amount: total };
  const later = operations.filter((o) => o.date > from);
  later.forEach((o, i) => {
    total += o.amount;
    // A day counts once all its operations are in.
    if (later[i + 1]?.date !== o.date && total < low.amount) low = { date: o.date, amount: total };
  });
  return low;
}

/** The operations after a balance. What came with an income that arrived counts at once. */
const operationsUntil = (d: BudgetData, balance: Day, from: Day, until: Day): Operation[] =>
  toOperations(
    d,
    occurrencesBetween(d, addDays(balance, 1), until).map((o) =>
      o.arrived && o.date > from ? { ...o, date: from } : o,
    ),
  );

/** What is left to live on until the next pay; undefined without a balance. */
export function livingNow(data: BudgetData, today: Day): LivingNow | undefined {
  const d = asOf(data, today);
  const last = latestCheckpoint(d);
  if (!last) return undefined;
  const balance: KnownBalance = { date: last.date, amount: last.amount };
  const from = today > balance.date ? today : balance.date;
  const pay = nextPay(d, from);
  const nextIncome = pay?.date;
  const p = d.budget.periodStartDay;
  const until = nextIncome
    ? addDays(nextIncome, -1)
    : periodEnd(addMonths(periodOf(from, p), MONTHS_AHEAD - 1), p);
  const all = operationsUntil(d, balance.date, from, until);
  const low = lowest(balance.amount, all, from);
  const operations = all.filter((o) => o.date <= low.date);
  return {
    today,
    from,
    balance,
    nextIncome,
    month: periodOf(pay ? addDays(earliestPay(d, pay), -1) : from, p),
    nextDue: pay && (pay.home ?? pay.date),
    late: pay?.home !== undefined && pay.home <= today,
    payDay: pay ? payDayOf(d, pay) : p,
    until,
    days: Math.max(1, diffDays(from, nextIncome ?? addDays(until, 1))),
    operations,
    later: all.filter((o) => o.date > low.date),
    ...flowsOf(operations),
    left: low.amount - d.budget.minBalance,
  };
}

/** What is planned in the coming days whether a late pay arrives or not: neither that pay nor what is paid with it. */
export function operationsWithoutPay(data: BudgetData, now: LivingNow, days: number): Operation[] {
  const d = asOf(data, now.today);
  return toOperations(
    d,
    occurrencesBetween(d, now.from, addDays(now.from, days)).filter(
      (o) => o.nature !== 'income' && !o.arrived && (o.home === undefined || o.waits),
    ),
  );
}

/** What the pay of a month leaves to live on until the next one. */
export function monthLiving(data: BudgetData, now: LivingNow, month: Month): MonthLiving {
  const d = asOf(data, now.today);
  const p = now.payDay;
  const operations = toOperations(d, occurrencesOf(d, periodStart(month, p), periodEnd(month, p)));
  const flows = flowsOf(operations);
  return { month, operations, ...flows, left: flows.income - flows.charges - flows.savings };
}

/** First and last day of a month that goes from one pay to the next. */
export const payMonthStart = (now: LivingNow, month: Month): Day => periodStart(month, now.payDay);
export const payMonthEnd = (now: LivingNow, month: Month): Day => periodEnd(month, now.payDay);

/** The months from the next pay on; none when no income is planned. */
export function monthsAhead(d: BudgetData, now: LivingNow, count = MONTHS_AHEAD): MonthLiving[] {
  if (now.nextDue === undefined) return [];
  const first = periodOf(now.nextDue, now.payDay);
  return Array.from({ length: count }, (_, i) => monthLiving(d, now, addMonths(first, i)));
}

/** A month like the others: the middle one when sorted by what is left (the lower one of two). */
export function typicalMonth(months: MonthLiving[]): MonthLiving | undefined {
  return [...months].sort((a, b) => a.left - b.left)[Math.floor((months.length - 1) / 2)];
}

/** The month that leaves the least (the first one when several do). */
export function tightestMonth(months: MonthLiving[]): MonthLiving | undefined {
  return months.reduce<MonthLiving | undefined>(
    (low, m) => (low === undefined || m.left < low.left ? m : low),
    undefined,
  );
}

/** The expense that weighs the most in `month` compared with `usual`, if one costs more than usual. */
export function extraExpense(month: MonthLiving, usual: MonthLiving): Operation | undefined {
  const cost = (m: MonthLiving) => {
    const out = new Map<string, number>();
    for (const o of m.operations)
      if (o.nature === 'expense' || o.nature === 'savings')
        out.set(o.itemId, (out.get(o.itemId) ?? 0) - o.amount);
    return out;
  };
  const before = cost(usual);
  let best: { extra: number; itemId: string; total: number } | undefined;
  for (const [itemId, total] of cost(month)) {
    const extra = total - (before.get(itemId) ?? 0);
    if (extra > 0 && (!best || extra > best.extra)) best = { extra, itemId, total };
  }
  const found = best && month.operations.find((o) => o.itemId === best.itemId);
  return best && found ? { ...found, amount: 0 - best.total } : undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// Months at risk

export interface Shortage {
  /** Absent when the money runs out before the next pay. */
  month?: Month;
  /** Money missing (positive). */
  missing: number;
}

/** Where the income does not cover the charges and the savings: before the next pay, then in the months after it. */
export function shortages(now: LivingNow, months: MonthLiving[]): Shortage[] {
  return [
    ...(now.left < 0 ? [{ missing: 0 - now.left }] : []),
    ...months.filter((m) => m.left < 0).map((m) => ({ month: m.month, missing: 0 - m.left })),
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// Payments on top of the budget (see simulation.ts)

export interface Payment {
  date: Day;
  /** Positive. */
  amount: number;
}

/** What is left before the next pay with these payments (the ones dated later do not count). */
export function leftWith(data: BudgetData, now: LivingNow, payments: Payment[]): number {
  const d = asOf(data, now.today);
  const all = [
    ...operationsUntil(d, now.balance.date, now.from, now.until),
    ...payments
      .filter((p) => p.date <= now.until)
      .map((p) => ({ date: p.date, amount: 0 - p.amount })),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return lowest(now.balance.amount, all, now.from).amount - d.budget.minBalance;
}

/** The month whose pay covers something on `day`; undefined before the next pay. */
export const payingMonth = (now: LivingNow, day: Day): Month | undefined =>
  now.nextIncome === undefined || day <= now.until ? undefined : periodOf(day, now.payDay);

/** The same day of the month, `n` months later. */
export const monthsLater = (day: Day, n: number): Day =>
  n === 0 ? day : clampedDay(addMonths(monthOf(day), n), dayOfMonthOf(day));
