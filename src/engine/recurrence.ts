import {
  addDays,
  clampedDay,
  dayOfMonthOf,
  monthIndex,
  monthFromIndex,
  monthOf,
  type Day,
  type Month,
} from './dates';
import { sortCheckpoints } from './checkpoints';
import { Money } from './money';
import { periodEnd, periodOf, periodStart } from './periods';
import type {
  AmountVersion,
  BudgetData,
  Checkpoint,
  Item,
  Nature,
  Occurrence,
  PendingOperation,
  Schedule,
} from './types';
import { effectiveItems } from './variants';

const STEP: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12 };

export function amountAt(versions: AmountVersion[], day: Day): number {
  const sorted = [...versions].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1));
  let amount = sorted[0]?.amount ?? 0;
  for (const v of sorted) if (v.effectiveFrom <= day) amount = v.amount;
  return amount;
}

const split = (total: number, n: number): number[] =>
  Money.fromMinorUnits(total)
    .allocate(Array(n).fill(1))
    .map((p) => p.minorUnits);

function* monthsBetween(from: Day, to: Day): Generator<Month> {
  const last = monthIndex(monthOf(to));
  for (let i = monthIndex(monthOf(from)); i <= last; i++) yield monthFromIndex(i);
}

interface Source {
  schedule: Schedule;
  spread?: { installments: number };
}

interface Raw {
  month: Month;
  date: Day;
  amount: number;
}

/** Raw occurrences (no nature) of a schedule within [from, to]. Invalid schedules yield nothing. */
function raw({ schedule, spread }: Source, from: Day, to: Day): Raw[] {
  const out: Raw[] = [];
  const inWindow = (d: Day) =>
    d >= from &&
    d <= to &&
    d >= schedule.start &&
    (schedule.end === undefined || d <= schedule.end);
  const firstMonth = monthOf(schedule.start);
  const day = schedule.dayOfMonth ?? dayOfMonthOf(schedule.start);

  if (spread) {
    // Spread: the total (amount in force on the start date) is fixed at creation and split over n installments.
    if (!Number.isInteger(spread.installments) || spread.installments < 1) return out;
    const parts = split(amountAt(schedule.versions, schedule.start), spread.installments);
    for (const m of monthsBetween(from, to)) {
      const i = monthIndex(m) - monthIndex(firstMonth);
      if (i < 0 || i >= spread.installments) continue;
      const date = clampedDay(m, day);
      const due = date < schedule.start ? schedule.start : date;
      if (inWindow(due)) out.push({ month: m, date: due, amount: parts[i]! });
    }
    return out;
  }
  if (schedule.periodicity === 'one-off') {
    if (inWindow(schedule.start))
      out.push({
        month: firstMonth,
        date: schedule.start,
        amount: amountAt(schedule.versions, schedule.start),
      });
    return out;
  }
  if (
    schedule.periodicity === 'every-n-months' &&
    (!Number.isInteger(schedule.n) || schedule.n! < 1)
  )
    return out;
  const step =
    schedule.periodicity === 'every-n-months' ? schedule.n! : (STEP[schedule.periodicity] ?? 1);
  for (const m of monthsBetween(from, to)) {
    const i = monthIndex(m) - monthIndex(firstMonth);
    if (i < 0 || i % step !== 0) continue;
    const date = clampedDay(m, day);
    if (inWindow(date)) out.push({ month: m, date, amount: amountAt(schedule.versions, date) });
  }
  return out;
}

const sourceOf = (p: Item): Source => ({ schedule: p, spread: p.spread });

/** Real amount entered for an item and a budget period, if any. */
function actualOf(d: BudgetData, itemId: string, period: Month): number | undefined {
  return d.actuals.find((a) => a.itemId === itemId && a.month === period)?.amount;
}

/**
 * Real amount of the occurrence of `p` dated `date`: the amount entered for its budget period, shared between the
 * occurrences of that period in the rare case where it holds several.
 */
function actualOn(d: BudgetData, p: Item, date: Day): number | undefined {
  if (d.actuals.length === 0) return undefined;
  const startDay = d.budget.periodStartDay;
  const period = periodOf(date, startDay);
  const actual = actualOf(d, p.id, period);
  if (actual === undefined) return undefined;
  const dates = raw(sourceOf(p), periodStart(period, startDay), periodEnd(period, startDay)).map(
    (o) => o.date,
  );
  return dates.length <= 1 ? actual : split(actual, dates.length)[dates.indexOf(date)];
}

/**
 * All occurrences (items, incomes, reimbursements) within [from, to], on their planned dates. Variable items (budgets
 * of day-to-day spending, kept in the data of older budgets) are not counted: what is left to live on covers them.
 * A real amount entered for a budget period replaces the planned one. The expected reimbursement stays the planned one.
 */
export function plannedOccurrences(d: BudgetData, from: Day, to: Day): Occurrence[] {
  const out: Occurrence[] = [];
  for (const p of effectiveItems(d)) {
    if (p.type === 'variable') continue;
    const nature: Nature = p.type === 'savings' ? 'savings' : 'expense';
    const adjusted = new Map(
      nature === 'savings' ? p.adjustments?.map((a) => [a.date, a.amount]) : [],
    );
    for (const o of raw(sourceOf(p), from, to)) {
      const planned = adjusted.get(o.date) ?? o.amount;
      out.push({
        itemId: p.id,
        month: o.month,
        date: o.date,
        amount: actualOn(d, p, o.date) ?? planned,
        nature,
      });
      const s = p.sharing;
      // Savings are not shared expenses: no reimbursement.
      if (!s || nature === 'savings' || s.rateBp <= 0 || s.rateBp > 10000) continue;
      if (o.date < s.start || (s.end !== undefined && o.date > s.end)) continue;
      // My share first (it gets any leftover cent), so the expected reimbursement stays prudent.
      const theirs = Money.fromMinorUnits(planned).allocate([10000 - s.rateBp, s.rateBp])[1]!
        .minorUnits;
      if (theirs > 0)
        out.push({
          itemId: p.id,
          month: o.month,
          date: o.date,
          amount: theirs,
          nature: 'reimbursement',
        });
    }
  }
  for (const r of d.incomes)
    for (const o of raw({ schedule: r }, from, to))
      out.push({ itemId: r.id, ...o, nature: 'income' });
  return out;
}

interface Moved {
  itemId: string;
  due: Day;
  date: Day;
}

/**
 * Operations still missing from a balance, with the date they really apply: the day after that balance, or after the
 * last of the balances in a row that they are missing from.
 */
function movedOperations(d: BudgetData): Map<string, Moved> {
  const out = new Map<string, Moved>();
  if (!d.checkpoints.some((c) => c.pending?.length)) return out;
  const cps = sortCheckpoints(d.checkpoints);
  const lists = (c: Checkpoint, p: PendingOperation) =>
    c.pending?.some((x) => x.itemId === p.itemId && x.date === p.date) ?? false;
  for (const p of cps.flatMap((c) => c.pending ?? [])) {
    let last: Day | undefined;
    for (const c of cps.filter((x) => x.date >= p.date)) {
      if (!lists(c, p)) break;
      last = c.date;
    }
    if (last !== undefined)
      out.set(movedKey(p.itemId, p.date), {
        itemId: p.itemId,
        due: p.date,
        date: addDays(last, 1),
      });
  }
  return out;
}
const movedKey = (itemId: string, due: Day) => `${due}|${itemId}`;

/** `plannedOccurrences`, where an operation that a balance did not include yet takes its real date (see `due`). */
export function occurrencesBetween(d: BudgetData, from: Day, to: Day): Occurrence[] {
  const moved = movedOperations(d);
  const planned = plannedOccurrences(d, from, to);
  if (moved.size === 0) return planned;
  const out = planned.filter((o) => !moved.has(movedKey(o.itemId, o.date)));
  for (const { itemId, due, date } of moved.values()) {
    if (date < from || date > to) continue;
    for (const o of plannedOccurrences(d, due, due))
      if (o.itemId === itemId) out.push({ ...o, month: monthOf(date), date, due });
  }
  return out;
}

export interface Flow {
  /** Expected income and reimbursements. */
  income: number;
  /** Expenses (savings excluded). */
  expenses: number;
  savings: number;
  /** income - expenses - savings. */
  net: number;
}

export interface DailyFlow {
  date: Day;
  /** Signed: positive is money in. */
  amount: number;
  nature: Nature;
}

/** 1 when the money comes in, -1 when it goes out. */
export const signOf = (n: Nature): 1 | -1 => (n === 'income' || n === 'reimbursement' ? 1 : -1);

/** Dated flows in (after, until]. */
export function dailyFlows(d: BudgetData, after: Day, until: Day): DailyFlow[] {
  const from = addDays(after, 1);
  if (from > until) return [];
  return occurrencesBetween(d, from, until).map((o) => ({
    date: o.date,
    amount: signOf(o.nature) * o.amount,
    nature: o.nature,
  }));
}

/** Totals of the flows in (after, until] (lower bound excluded, upper bound included). */
export function flowBetween(d: BudgetData, after: Day, until: Day): Flow {
  const f: Flow = { income: 0, expenses: 0, savings: 0, net: 0 };
  for (const e of dailyFlows(d, after, until)) {
    if (e.nature === 'expense') f.expenses -= e.amount;
    else if (e.nature === 'savings') f.savings -= e.amount;
    else f.income += e.amount;
    f.net += e.amount;
  }
  return f;
}
