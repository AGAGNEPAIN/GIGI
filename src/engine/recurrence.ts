import {
  addDays,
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
import { Money } from './money';
import type { AmountVersion, BudgetData, Nature, Occurrence, Schedule } from './types';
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

/** Raw occurrences (no nature) of a schedule within [from, to]. Invalid schedules yield nothing. */
function raw({ schedule, spread, variable }: Source, from: Day, to: Day): Raw[] {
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
    if (variable) {
      if (schedule.end !== undefined && m > monthOf(schedule.end)) continue;
      const envelope = amountAt(schedule.versions, startOfMonth(m));
      const n = dayOfMonthOf(endOfMonth(m));
      const fromDay = m === firstMonth ? dayOfMonthOf(schedule.start) : 1;
      const toDay =
        schedule.end !== undefined && m === monthOf(schedule.end) ? dayOfMonthOf(schedule.end) : n;
      if (fromDay === 1 && toDay === n) out.push({ month: m, amount: envelope });
      else if (fromDay <= toDay)
        out.push({
          month: m,
          amount: sumParts(split(envelope, n), fromDay, toDay),
          envelope,
          fromDay,
          toDay,
        });
    } else {
      const date = clampedDay(m, day);
      if (inWindow(date)) out.push({ month: m, date, amount: amountAt(schedule.versions, date) });
    }
  }
  return out;
}

/** All occurrences (items, incomes, reimbursements) within [from, to]. Variable items yield one occurrence per calendar month touched by the window (whole month amounts). */
export function occurrencesBetween(d: BudgetData, from: Day, to: Day): Occurrence[] {
  const out: Occurrence[] = [];
  for (const p of effectiveItems(d)) {
    const nature: Nature = p.type === 'savings' ? 'savings' : 'expense';
    for (const o of raw(
      { schedule: p, spread: p.spread, variable: p.type === 'variable' },
      from,
      to,
    )) {
      out.push({
        itemId: p.id,
        month: o.month,
        date: o.date,
        amount: o.amount,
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
      const n = dayOfMonthOf(endOfMonth(o.month));
      let fromDay = o.fromDay ?? 1;
      let toDay = o.toDay ?? n;
      if (monthOf(s.start) > o.month || (s.end !== undefined && monthOf(s.end) < o.month)) continue;
      if (monthOf(s.start) === o.month) fromDay = Math.max(fromDay, dayOfMonthOf(s.start));
      if (s.end !== undefined && monthOf(s.end) === o.month)
        toDay = Math.min(toDay, dayOfMonthOf(s.end));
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
    for (const o of raw({ schedule: r, variable: false }, from, to)) {
      out.push({ itemId: r.id, month: o.month, date: o.date, amount: o.amount, nature: 'income' });
    }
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

/** Daily flows in (after, until]; variable amounts are spread evenly over the days of their month. */
export function dailyFlows(d: BudgetData, after: Day, until: Day): DailyFlow[] {
  const from = addDays(after, 1);
  if (from > until) return [];
  const out: DailyFlow[] = [];
  for (const o of occurrencesBetween(d, from, until)) {
    if (o.date !== undefined) {
      out.push({ date: o.date, amount: sign(o.nature) * o.amount, nature: o.nature });
      continue;
    }
    const last = endOfMonth(o.month);
    const n = dayOfMonthOf(last);
    const parts = split(o.envelope ?? o.amount, n);
    const first = Math.max(from > startOfMonth(o.month) ? dayOfMonthOf(from) : 1, o.fromDay ?? 1);
    const lastDay = Math.min(until < last ? dayOfMonthOf(until) : n, o.toDay ?? n);
    for (let day = first; day <= lastDay; day++)
      out.push({
        date: clampedDay(o.month, day),
        amount: sign(o.nature) * parts[day - 1]!,
        nature: o.nature,
      });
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

/**
 * Like `occurrencesBetween`, but a variable occurrence (spread over the days of its calendar month) is clipped to the
 * days inside [from, to]: its amount is the sum of the daily parts of those days. Used to total a budget period,
 * which can start or end in the middle of a calendar month. A window covering the whole month changes nothing.
 */
export function occurrencesIn(d: BudgetData, from: Day, to: Day): Occurrence[] {
  const out: Occurrence[] = [];
  for (const o of occurrencesBetween(d, from, to)) {
    if (o.date !== undefined) {
      out.push(o);
      continue;
    }
    const monthStart = startOfMonth(o.month);
    const monthEnd = endOfMonth(o.month);
    const n = dayOfMonthOf(monthEnd);
    const fromDay = o.fromDay ?? 1;
    const toDay = o.toDay ?? n;
    const lo = Math.max(from > monthStart ? dayOfMonthOf(from) : 1, fromDay);
    const hi = Math.min(to < monthEnd ? dayOfMonthOf(to) : n, toDay);
    if (from > monthEnd || to < monthStart || lo > hi) continue;
    if (lo === fromDay && hi === toDay) {
      out.push(o);
      continue;
    }
    const envelope = o.envelope ?? o.amount;
    out.push({
      ...o,
      amount: sumParts(split(envelope, n), lo, hi),
      envelope,
      fromDay: lo,
      toDay: hi,
    });
  }
  return out;
}
