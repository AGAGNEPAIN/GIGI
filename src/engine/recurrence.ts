import {
  addDays,
  addMonths,
  clampedDay,
  dayOfMonthOf,
  endOfMonth,
  monthIndex,
  monthFromIndex,
  monthOf,
  startOfMonth,
  type Day,
  type Month,
} from './dates';
import { sortCheckpoints } from './checkpoints';
import { Money } from './money';
import { periodEnd, periodOf, periodStart } from './periods';
import type {
  AmountVersion,
  Arrival,
  BudgetData,
  Checkpoint,
  Income,
  Item,
  Nature,
  Occurrence,
  PendingOperation,
  Schedule,
} from './types';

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

/** The income an item leaves with, if any. */
export function payOf(d: BudgetData, p: Item): Income | undefined {
  if (p.payWith === undefined || p.periodicity === 'one-off' || p.spread) return undefined;
  return d.incomes.find(
    (i) => i.id === p.payWith && i.periodicity !== 'one-off' && i.dayOfMonth !== undefined,
  );
}

/** An income without a fixed day. */
export const varies = (i: Income): boolean =>
  i.earliestDay !== undefined && i.dayOfMonth !== undefined && i.periodicity !== 'one-off';

/** An item paid with an income is planned on the day that income is. */
const sourceOf = (d: BudgetData, p: Item): Source => {
  const pay = payOf(d, p);
  return { schedule: pay ? { ...p, dayOfMonth: pay.dayOfMonth } : p, spread: p.spread };
};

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
  const dates = raw(sourceOf(d, p), periodStart(period, startDay), periodEnd(period, startDay)).map(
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
  for (const p of d.items) {
    if (p.type === 'variable') continue;
    const nature: Nature = p.type === 'savings' ? 'savings' : 'expense';
    const adjusted = new Map(
      nature === 'savings' ? p.adjustments?.map((a) => [a.date, a.amount]) : [],
    );
    for (const o of raw(sourceOf(d, p), from, to)) {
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
    for (const o of raw({ schedule: r }, from, to)) {
      const received = arrivalOf(d, r.id, o.month)?.amount;
      out.push({ itemId: r.id, ...o, amount: received ?? o.amount, nature: 'income' });
    }
  return out;
}

export const arrivalOf = (d: BudgetData, incomeId: string, month: Month): Arrival | undefined =>
  d.arrivals?.find((a) => a.incomeId === incomeId && a.month === month);

interface Moved {
  itemId: string;
  due: Day;
  date: Day;
  home?: Day;
  arrived?: boolean;
  waits?: boolean;
}
const movedKey = (itemId: string, due: Day) => `${due}|${itemId}`;

/**
 * Operations that do not apply on their planned date:
 * - an income and the items paid with it, on the day it really arrived;
 * - those still missing from a balance: the day after it, or after the last of the balances in a row they are missing
 *   from.
 */
function movedOperations(d: BudgetData): Map<string, Moved> {
  const out = new Map<string, Moved>();
  for (const a of d.arrivals ?? []) {
    const income = d.incomes.find((i) => i.id === a.incomeId);
    if (!income) continue;
    const [from, to] = [startOfMonth(a.month), endOfMonth(a.month)];
    const move = (itemId: string, due: Day, waits: boolean) =>
      out.set(movedKey(itemId, due), {
        itemId,
        due,
        date: waits ? (a.waitingUntil ?? a.date) : a.date,
        home: due,
        arrived: !a.expected && !waits,
        waits: waits && a.waitingUntil !== undefined,
      });
    for (const o of raw({ schedule: income }, from, to)) move(a.incomeId, o.date, false);
    for (const p of d.items)
      if (payOf(d, p)?.id === a.incomeId)
        for (const o of raw(sourceOf(d, p), from, to))
          move(p.id, o.date, a.waiting?.includes(p.id) ?? false);
  }
  if (!d.checkpoints.some((c) => c.pending?.length)) return out;
  const cps = sortCheckpoints(d.checkpoints);
  const lists = (c: Checkpoint, p: PendingOperation) =>
    c.pending?.some((x) => x.itemId === p.itemId && x.date === p.date) ?? false;
  for (const p of cps.flatMap((c) => c.pending ?? [])) {
    const key = movedKey(p.itemId, p.date);
    const moved = out.get(key);
    let last: Day | undefined;
    for (const c of cps.filter((x) => x.date >= (moved?.date ?? p.date))) {
      if (!lists(c, p)) break;
      last = c.date;
    }
    if (last === undefined) continue;
    const item = d.items.find((i) => i.id === p.itemId);
    const pay = item ? payOf(d, item) : d.incomes.find((i) => i.id === p.itemId);
    out.set(key, {
      ...(pay && varies(pay) ? { home: p.date } : {}),
      ...moved,
      itemId: p.itemId,
      due: p.date,
      date: addDays(last, 1),
    });
  }
  return out;
}

function placed(d: BudgetData, from: Day, to: Day, dayOf: (m: Moved) => Day): Occurrence[] {
  const moved = movedOperations(d);
  const planned = plannedOccurrences(d, from, to);
  if (moved.size === 0) return planned;
  const out = planned.filter((o) => !moved.has(movedKey(o.itemId, o.date)));
  for (const m of moved.values()) {
    if (dayOf(m) < from || dayOf(m) > to) continue;
    const { itemId, due, date, home, arrived, waits } = m;
    for (const o of plannedOccurrences(d, due, due))
      if (o.itemId === itemId)
        out.push({
          ...o,
          month: monthOf(date),
          date,
          due,
          ...(home === undefined ? {} : { home }),
          ...(arrived ? { arrived } : {}),
          ...(waits ? { waits } : {}),
        });
  }
  return out;
}

/** `plannedOccurrences`, where an operation that did not happen on its planned day takes its real date (see `due`). */
export const occurrencesBetween = (d: BudgetData, from: Day, to: Day): Occurrence[] =>
  placed(d, from, to, (m) => m.date);

/**
 * The operations of a month that goes from `from` to `to`. An income without a fixed day, and what is paid with it,
 * stay in the month they were planned in, even when they happen a few days before or after it.
 */
export const occurrencesOf = (d: BudgetData, from: Day, to: Day): Occurrence[] =>
  placed(d, from, to, (m) => m.home ?? m.date);

/**
 * What the bank balance at the end of `day` holds of the months after it, less what it misses of the months before:
 * the money of incomes, and of the items paid with them, that came before or after the month they belong to.
 */
export function aheadAt(d: BudgetData, day: Day): number {
  let net = 0;
  for (const m of movedOperations(d).values()) {
    if (m.home === undefined || m.home > day === m.date > day) continue;
    for (const o of plannedOccurrences(d, m.due, m.due))
      if (o.itemId === m.itemId) net += (m.date <= day ? 1 : -1) * signOf(o.nature) * o.amount;
  }
  return net;
}

/** How far back an income that never arrived is still waited for. */
const LATE_MONTHS = 2;

/** The planned dates of an income, whatever really happened. */
export const plannedDates = (income: Income, from: Day, to: Day): Day[] =>
  raw({ schedule: income }, from, to).map((o) => o.date);

/**
 * The budget seen from `today`: money that is not there is not counted. The last income without a fixed day whose
 * latest date is reached, that nobody said had arrived and that no balance covers, is expected tomorrow at best, with
 * what is paid with it. So are the items that had not left yet when their income arrived.
 * Only to compute figures: the result is never stored.
 */
export function asOf(d: BudgetData, today: Day): BudgetData {
  const last = sortCheckpoints(d.checkpoints).at(-1);
  if (!last) return d;
  const tomorrow = addDays(today, 1);
  const moved = movedOperations(d);
  const covered = (itemId: string, due: Day) =>
    (moved.get(movedKey(itemId, due))?.date ?? due) <= last.date;
  let changed = false;
  const arrivals = (d.arrivals ?? []).map((a) => {
    if (!a.waiting?.length || a.expected) return a;
    const income = d.incomes.find((i) => i.id === a.incomeId);
    const due = income && plannedDates(income, startOfMonth(a.month), endOfMonth(a.month))[0];
    const waiting = a.waiting.filter((id) => due !== undefined && !covered(id, due));
    changed = true;
    return { ...a, waiting, waitingUntil: tomorrow };
  });
  for (const income of d.incomes) {
    if (!varies(income)) continue;
    const from = startOfMonth(addMonths(monthOf(today), -LATE_MONTHS));
    const due = plannedDates(income, from, today).at(-1);
    if (due === undefined || arrivalOf(d, income.id, monthOf(due)) || covered(income.id, due))
      continue;
    arrivals.push({ incomeId: income.id, month: monthOf(due), date: tomorrow, expected: true });
    changed = true;
  }
  return changed ? { ...d, arrivals } : d;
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
