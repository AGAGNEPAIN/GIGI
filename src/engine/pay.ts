import { sortCheckpoints } from './checkpoints';
import {
  addDays,
  addMonths,
  clampedDay,
  diffDays,
  endOfMonth,
  monthOf,
  startOfMonth,
  type Day,
  type Month,
} from './dates';
import {
  arrivalOf,
  asOf,
  occurrencesBetween,
  payOf,
  plannedDates,
  plannedOccurrences,
  varies,
} from './recurrence';
import type { Arrival, BudgetData, Checkpoint, Income, Item } from './types';

/** Incomes without a fixed day: when they are expected, and what happens when they arrive. */

/** The first day an income planned on `due` can arrive on. */
export function earliestDate(income: Income, due: Day): Day {
  const { earliestDay, dayOfMonth } = income;
  if (earliestDay === undefined) return due;
  const month = earliestDay > (dayOfMonth ?? 31) ? addMonths(monthOf(due), -1) : monthOf(due);
  const day = clampedDay(month, earliestDay);
  return day < due ? day : due;
}

export interface PaidWith {
  itemId: string;
  label: string;
  /** Minor units, > 0. */
  amount: number;
  nature: 'expense' | 'savings';
}

/** The next arrival of an income without a fixed day. */
export interface ExpectedPay {
  incomeId: string;
  label: string;
  type: Income['type'];
  /** Calendar month of `due`: it names the arrival. */
  month: Month;
  earliest: Day;
  /** The latest usual date, on which the figures count on it. */
  due: Day;
  amount: number;
  /** It can arrive any day now. */
  open: boolean;
  /** Days since the latest date; 0 when it is not late. */
  lateDays: number;
  /** The items that leave with it. */
  paidWith: PaidWith[];
}

/** The items paid with an income, on its planned date `due`. */
export function paidWith(d: BudgetData, incomeId: string, due: Day): PaidWith[] {
  const items = new Map(
    d.items.filter((p) => payOf(d, p)?.id === incomeId).map((p) => [p.id, p.label]),
  );
  return plannedOccurrences(d, due, due).flatMap(({ itemId, amount, nature }) =>
    items.has(itemId) && amount > 0 && (nature === 'expense' || nature === 'savings')
      ? [{ itemId, label: items.get(itemId)!, amount, nature }]
      : [],
  );
}

const MONTHS_LOOKED_AT = 13;

/** The first income without a fixed day that is still to come; undefined without a balance or when there is none. */
export function expectedPay(d: BudgetData, today: Day): ExpectedPay | undefined {
  if (d.checkpoints.length === 0) return undefined;
  const seen = asOf(d, today);
  const end = endOfMonth(addMonths(monthOf(today), MONTHS_LOOKED_AT));
  const pays = d.incomes.filter(varies).flatMap((income) => {
    const late = seen.arrivals?.find((a) => a.expected && a.incomeId === income.id);
    const due = late
      ? plannedDates(income, startOfMonth(late.month), endOfMonth(late.month))[0]
      : plannedDates(income, addDays(today, 1), end).find(
          (day) => !arrivalOf(d, income.id, monthOf(day)),
        );
    if (due === undefined) return [];
    const earliest = earliestDate(income, due);
    const planned = plannedOccurrences(d, due, due).find(
      (o) => o.itemId === income.id && o.nature === 'income',
    );
    return [
      {
        incomeId: income.id,
        label: income.label,
        type: income.type,
        month: monthOf(due),
        earliest,
        due,
        amount: planned?.amount ?? 0,
        open: today >= earliest,
        lateDays: Math.max(0, diffDays(due, today)),
        paidWith: paidWith(d, income.id, due),
      },
    ];
  });
  return pays.sort((a, b) => (a.due < b.due ? -1 : 1))[0];
}

const withArrival = (d: BudgetData, arrival: Arrival): BudgetData => ({
  ...d,
  arrivals: [
    ...(d.arrivals ?? []).filter(
      (a) => a.incomeId !== arrival.incomeId || a.month !== arrival.month,
    ),
    arrival,
  ],
});

/**
 * An income arrived. `inBalance` says whether the last balance, when it is not older than the arrival, already holds
 * it: otherwise the income, and what left with it, are noted as missing from that balance.
 */
export function confirmArrival(
  d: BudgetData,
  { arrival, inBalance }: { arrival: Arrival; inBalance: boolean },
): BudgetData {
  const next = withArrival(d, arrival);
  const last = sortCheckpoints(d.checkpoints).at(-1);
  const income = d.incomes.find((i) => i.id === arrival.incomeId);
  if (!last || !income || last.date < arrival.date) return next;
  const due = plannedDates(income, startOfMonth(arrival.month), endOfMonth(arrival.month))[0];
  if (due === undefined) return next;
  const all = [arrival.incomeId, ...paidWith(d, arrival.incomeId, due).map((p) => p.itemId)];
  const missing = inBalance ? (arrival.waiting ?? []) : all;
  const pending = [
    ...(last.pending ?? []).filter((p) => p.date !== due || !all.includes(p.itemId)),
    ...missing.map((itemId) => ({ itemId, date: due })),
  ];
  return {
    ...next,
    checkpoints: next.checkpoints.map((c) => {
      if (c !== last) return c;
      const changed = { ...c, pending };
      if (pending.length === 0) delete (changed as Checkpoint).pending;
      return changed;
    }),
  };
}

/** Undoes an arrival typed by mistake: the income is expected again. */
export function removeArrival(d: BudgetData, incomeId: string, month: Month): BudgetData {
  return {
    ...d,
    arrivals: (d.arrivals ?? []).filter((a) => a.incomeId !== incomeId || a.month !== month),
  };
}

/** Removes an income, its arrivals and the links of the items paid with it, which keep the day they were planned on. */
export function forgetIncome(d: BudgetData, incomeId: string): BudgetData {
  const day = d.incomes.find((i) => i.id === incomeId)?.dayOfMonth;
  return {
    ...d,
    incomes: d.incomes.filter((i) => i.id !== incomeId),
    items: d.items.map((p) => {
      if (p.payWith !== incomeId) return p;
      const item: Item = { ...p, ...(day === undefined ? {} : { dayOfMonth: day }) };
      delete item.payWith;
      return item;
    }),
    ...(d.arrivals ? { arrivals: d.arrivals.filter((a) => a.incomeId !== incomeId) } : {}),
  };
}

/** Whether an operation planned on `due` is already in the balance dated `day`. */
export const heldBy = (d: BudgetData, itemId: string, due: Day, day: Day): boolean =>
  !occurrencesBetween(
    d,
    addDays(day, 1),
    endOfMonth(addMonths(monthOf(day), MONTHS_LOOKED_AT)),
  ).some((o) => o.itemId === itemId && (o.due ?? o.date) === due);
