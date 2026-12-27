import {
  addDays,
  clampedDay,
  dayOfMonthOf,
  diffDays,
  monthIndex,
  monthFromIndex,
  monthOf,
  startOfMonth,
  type Day,
  type Month,
} from './dates';
import { sortCheckpoints } from './checkpoints';
import { Money } from './money';
import { daysInPeriod, periodEnd, periodOf, periodsBetween, periodStart } from './periods';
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
const sumParts = (parts: number[], fromDay: number, toDay: number): number =>
  parts.slice(fromDay - 1, toDay).reduce((a, b) => a + b, 0);

function* monthsBetween(from: Day, to: Day): Generator<Month> {
  const last = monthIndex(monthOf(to));
  for (let i = monthIndex(monthOf(from)); i <= last; i++) yield monthFromIndex(i);
}

interface Source {
  schedule: Schedule;
  spread?: { installments: number };
  variable: boolean;
}

interface Raw {
  month: Month;
  date?: Day;
  amount: number;
  envelope?: number;
  fromDay?: number;
  toDay?: number;
}

/**
 * Days (1-based, inclusive) of the budget period `month` on which a variable amount running from `start` to `end`
 * applies. The first of the calendar month that names the period is the reference: an amount that already runs that day
 * counts from the start of the period, one that ended before it does not count at all. So a budget starting on
 * January 1st is whole in January even when that period begins on December 29th.
 */
function activeDays(
  month: Month,
  start: Day,
  end: Day | undefined,
  startDay: number,
): [number, number] | undefined {
  const reference = startOfMonth(month);
  if (end !== undefined && end < reference) return undefined;
  const first = periodStart(month, startDay);
  const n = daysInPeriod(month, startDay);
  const fromDay = start <= reference ? 1 : diffDays(first, start) + 1;
  const toDay = end === undefined ? n : Math.min(n, diffDays(first, end) + 1);
  return fromDay <= toDay ? [fromDay, toDay] : undefined;
}

/**
 * Raw occurrences (no nature) of a schedule within [from, to]. Invalid schedules yield nothing. Dated occurrences belong
 * to calendar months; a variable amount is a budget of the budget period (starting on `startDay`), the same whatever its
 * number of days.
 */
function raw({ schedule, spread, variable }: Source, from: Day, to: Day, startDay: number): Raw[] {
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
  if (variable) {
    const firstPeriod = monthIndex(periodOf(schedule.start, startDay));
    for (const m of periodsBetween(from, to, startDay)) {
      const i = monthIndex(m) - firstPeriod;
      if (i < 0 || i % step !== 0) continue;
      const active = activeDays(m, schedule.start, schedule.end, startDay);
      if (!active) continue;
      const envelope = amountAt(schedule.versions, startOfMonth(m));
      const n = daysInPeriod(m, startDay);
      const [fromDay, toDay] = active;
      if (fromDay === 1 && toDay === n) out.push({ month: m, amount: envelope });
      else
        out.push({
          month: m,
          amount: sumParts(split(envelope, n), fromDay, toDay),
          envelope,
          fromDay,
          toDay,
        });
    }
    return out;
  }
  for (const m of monthsBetween(from, to)) {
    const i = monthIndex(m) - monthIndex(firstMonth);
    if (i < 0 || i % step !== 0) continue;
    const date = clampedDay(m, day);
    if (inWindow(date)) out.push({ month: m, date, amount: amountAt(schedule.versions, date) });
  }
  return out;
}

const sourceOf = (p: Item): Source => ({
  schedule: p,
  spread: p.spread,
  variable: p.type === 'variable',
});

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
  const dates = raw(
    sourceOf(p),
    periodStart(period, startDay),
    periodEnd(period, startDay),
    startDay,
  ).map((o) => o.date);
  return dates.length <= 1 ? actual : split(actual, dates.length)[dates.indexOf(date)];
}

/** Real amount entered for a variable item and a budget period, spread evenly over the days it is active in it. */
function actualDays(d: BudgetData, p: Item, period: Month): Map<Day, number> | undefined {
  const actual = actualOf(d, p.id, period);
  if (actual === undefined) return undefined;
  const startDay = d.budget.periodStartDay;
  const from = periodStart(period, startDay);
  const [o] = raw(sourceOf(p), from, periodEnd(period, startDay), startDay);
  if (!o) return undefined;
  const first = o.fromDay ?? 1;
  const last = o.toDay ?? daysInPeriod(period, startDay);
  const days = Array.from({ length: last - first + 1 }, (_, i) => addDays(from, first - 1 + i));
  const parts = split(actual, days.length);
  return new Map(days.map((day, i) => [day, parts[i]!]));
}

/**
 * All occurrences (items, incomes, reimbursements) within [from, to], on their planned dates. Variable items yield one
 * occurrence per budget period touched by the window (whole period amounts).
 * A real amount entered for a budget period replaces the planned one of a dated item; `dailyFlows` does it for a
 * variable item. The expected reimbursement stays the planned one.
 */
export function plannedOccurrences(d: BudgetData, from: Day, to: Day): Occurrence[] {
  const out: Occurrence[] = [];
  const startDay = d.budget.periodStartDay;
  for (const p of effectiveItems(d)) {
    const nature: Nature = p.type === 'savings' ? 'savings' : 'expense';
    const adjusted = new Map(
      nature === 'savings' ? p.adjustments?.map((a) => [a.date, a.amount]) : [],
    );
    for (const o of raw(sourceOf(p), from, to, startDay)) {
      if (o.date !== undefined) o.amount = adjusted.get(o.date) ?? o.amount;
      out.push({
        itemId: p.id,
        month: o.month,
        date: o.date,
        amount: (o.date === undefined ? undefined : actualOn(d, p, o.date)) ?? o.amount,
        nature,
        envelope: o.envelope,
        fromDay: o.fromDay,
        toDay: o.toDay,
      });
      const s = p.sharing;
      // Savings are not shared expenses: no reimbursement.
      if (!s || nature === 'savings' || s.rateBp <= 0 || s.rateBp > 10000) continue;
      // My share first (it gets any leftover cent), so the expected reimbursement stays prudent.
      const theirs = (amount: number) =>
        Money.fromMinorUnits(amount).allocate([10000 - s.rateBp, s.rateBp])[1]!.minorUnits;
      if (o.date !== undefined) {
        if (o.date < s.start || (s.end !== undefined && o.date > s.end)) continue;
        const r = theirs(o.amount);
        if (r > 0)
          out.push({
            itemId: p.id,
            month: o.month,
            date: o.date,
            amount: r,
            nature: 'reimbursement',
          });
        continue;
      }
      // Variable: the reimbursement covers only the days that are both active and shared.
      const n = daysInPeriod(o.month, startDay);
      const shared = activeDays(o.month, s.start, s.end, startDay);
      if (!shared) continue;
      const fromDay = Math.max(o.fromDay ?? 1, shared[0]);
      const toDay = Math.min(o.toDay ?? n, shared[1]);
      if (fromDay > toDay) continue;
      const envelope = theirs(o.envelope ?? o.amount);
      const amount = sumParts(split(envelope, n), fromDay, toDay);
      if (amount > 0)
        out.push({
          itemId: p.id,
          month: o.month,
          amount,
          nature: 'reimbursement',
          envelope,
          fromDay,
          toDay,
        });
    }
  }
  for (const r of d.incomes) {
    for (const o of raw({ schedule: r, variable: false }, from, to, startDay)) {
      out.push({ itemId: r.id, month: o.month, date: o.date, amount: o.amount, nature: 'income' });
    }
  }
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
  const out = planned.filter((o) => o.date === undefined || !moved.has(movedKey(o.itemId, o.date)));
  for (const { itemId, due, date } of moved.values()) {
    if (date < from || date > to) continue;
    for (const o of plannedOccurrences(d, due, due))
      if (o.itemId === itemId && o.date !== undefined)
        out.push({ ...o, month: monthOf(date), date, due });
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

const sign = (n: Nature) => (n === 'income' || n === 'reimbursement' ? 1 : -1);

/** Daily flows in (after, until]; variable amounts are spread evenly over the days of their budget period. */
export function dailyFlows(d: BudgetData, after: Day, until: Day): DailyFlow[] {
  const from = addDays(after, 1);
  if (from > until) return [];
  const out: DailyFlow[] = [];
  const startDay = d.budget.periodStartDay;
  const withActual = new Map(
    effectiveItems(d)
      .filter((p) => p.type === 'variable' && d.actuals.some((a) => a.itemId === p.id))
      .map((p) => [p.id, { item: p, periods: new Map<Month, Map<Day, number> | undefined>() }]),
  );
  const actualPart = (itemId: string, day: Day): number | undefined => {
    const own = withActual.get(itemId);
    if (!own) return undefined;
    const period = periodOf(day, d.budget.periodStartDay);
    if (!own.periods.has(period)) own.periods.set(period, actualDays(d, own.item, period));
    return own.periods.get(period)?.get(day);
  };
  for (const o of occurrencesBetween(d, from, until)) {
    if (o.date !== undefined) {
      out.push({ date: o.date, amount: sign(o.nature) * o.amount, nature: o.nature });
      continue;
    }
    const start = periodStart(o.month, startDay);
    const n = daysInPeriod(o.month, startDay);
    const parts = split(o.envelope ?? o.amount, n);
    const first = Math.max(diffDays(start, from) + 1, o.fromDay ?? 1);
    const last = Math.min(diffDays(start, until) + 1, o.toDay ?? n);
    for (let k = first; k <= last; k++) {
      const date = addDays(start, k - 1);
      const actual = o.nature === 'expense' ? actualPart(o.itemId, date) : undefined;
      out.push({ date, amount: sign(o.nature) * (actual ?? parts[k - 1]!), nature: o.nature });
    }
  }
  return out;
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
