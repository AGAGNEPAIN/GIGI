import { addDays, diffDays, shiftMonths, startOfMonth, type Day } from './dates';
import { Money } from './money';
import { daysInPeriod, periodEnd, periodOf, periodStart, periodsBetween } from './periods';
import { flowBetween } from './recurrence';
import type { BudgetData, Checkpoint } from './types';

export interface Measure {
  from: Day;
  to: Day;
  days: number;
  /** Untracked spending measured over the interval (minor units, may be negative). */
  untracked: number;
  /** Minor units per day (a float: only rounded when converted to money). */
  rate: number;
}

export interface Rate {
  rate: number;
  active: boolean;
  measures: Measure[];
  reason?: 'disabled' | 'no-checkpoint' | 'insufficient-history';
}

export const MIN_INTERVAL_DAYS = 7;
export const WINDOW_MONTHS = 6;

/** Expected balance at d2 starting from (d1, b1), before any provision (§8). */
export function expectedBalance(d: BudgetData, d1: Day, b1: number, d2: Day): number {
  return b1 + flowBetween(d, d1, d2).net;
}

export function sortCheckpoints(cps: Checkpoint[]): Checkpoint[] {
  const byDate = new Map<string, Checkpoint>();
  for (const p of [...cps].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)))
    byDate.set(p.date, p);
  return [...byDate.values()];
}

/** Checkpoints kept for measuring: an interval shorter than 7 days is merged with the next one. */
export function effectiveCheckpoints(cps: Checkpoint[]): Checkpoint[] {
  const out: Checkpoint[] = [];
  // An exceptional amount declared on a dropped checkpoint moves to the next kept one.
  let pending = 0;
  for (const p of sortCheckpoints(cps)) {
    const prev = out.at(-1);
    if (!prev || diffDays(prev.date, p.date) >= MIN_INTERVAL_DAYS) {
      const total = (p.exceptional ?? 0) + pending;
      out.push(total > 0 ? { ...p, exceptional: total } : p);
      pending = 0;
    } else pending += p.exceptional ?? 0;
  }
  return out;
}

export function measures(d: BudgetData): Measure[] {
  const eff = effectiveCheckpoints(d.checkpoints);
  const out: Measure[] = [];
  for (let i = 1; i < eff.length; i++) {
    const a = eff[i - 1]!;
    const b = eff[i]!;
    const days = diffDays(a.date, b.date);
    const untracked =
      expectedBalance(d, a.date, a.amount, b.date) - b.amount - (b.exceptional ?? 0);
    out.push({ from: a.date, to: b.date, days, untracked, rate: untracked / days });
  }
  return out;
}

export function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const t = [...xs].sort((a, b) => a - b);
  const m = Math.floor(t.length / 2);
  return t.length % 2 ? t[m]! : (t[m - 1]! + t[m]!) / 2;
}

/** Daily untracked-spending rate: median of the measures over at most 6 months; 0 without a month of history. */
export function dailyRate(d: BudgetData): Rate {
  if (!d.budget.provisionEnabled)
    return { rate: 0, active: false, measures: [], reason: 'disabled' };
  const raw = sortCheckpoints(d.checkpoints);
  if (raw.length < 2) return { rate: 0, active: false, measures: [], reason: 'no-checkpoint' };
  const eff = effectiveCheckpoints(d.checkpoints);
  const all = measures(d);
  // One month of history, in calendar months, measured between the first and the latest real checkpoints.
  if (eff.length < 2 || shiftMonths(raw[0]!.date, 1) > raw.at(-1)!.date)
    return { rate: 0, active: false, measures: all, reason: 'insufficient-history' };
  const windowStart = shiftMonths(raw.at(-1)!.date, -WINDOW_MONTHS);
  const inWindow = all.filter((m) => m.to > windowStart);
  return {
    rate: Math.max(0, median(inWindow.map((m) => m.rate))),
    active: true,
    measures: inWindow,
  };
}

export type BalanceState = 'first' | 'consistent' | 'unusual' | 'recent';

export interface BalanceAssessment {
  state: BalanceState;
  entered: number;
  expected?: number;
  untracked?: number;
  days?: number;
}

/** Guard rail on entry: is the balance plausible? (more than 3 times the median measured rate asks for confirmation) */
export function assessBalance(
  d: BudgetData,
  date: Day,
  amount: number,
  exceptional = 0,
): BalanceAssessment {
  const prev = sortCheckpoints(d.checkpoints)
    .filter((p) => p.date < date)
    .at(-1);
  if (!prev) return { state: 'first', entered: amount };
  const days = diffDays(prev.date, date);
  const expected = expectedBalance(d, prev.date, prev.amount, date);
  const untracked = expected - amount - exceptional;
  const base = { entered: amount, expected, untracked, days };
  if (days < MIN_INTERVAL_DAYS) return { state: 'recent', ...base };
  const windowStart = shiftMonths(prev.date, -WINDOW_MONTHS);
  const med = median(
    measures(d)
      .filter((m) => m.to > windowStart)
      .map((m) => m.rate),
  );
  // Too low OR too high (typo): the implied untracked rate is far from the usual one.
  if (med > 0 && Math.abs(untracked / days) > 3 * med) return { state: 'unusual', ...base };
  return { state: 'consistent', ...base };
}

export interface ProjectionRate {
  /** Minor units per day (a float). */
  rate: number;
  active: boolean;
  /** 'chosen' = the envelope set by the user; 'measured' = median of the past; 'none' = no provision. */
  source: 'chosen' | 'measured' | 'none';
  reason?: Rate['reason'];
}

/** The chosen monthly envelope when the provision is on and an amount was set. */
export function chosenEnvelope(d: BudgetData): number | undefined {
  return d.budget.provisionEnabled ? d.budget.untrackedMonthly : undefined;
}

/**
 * Daily untracked-spending rate used to PROJECT (and to show as the "provision used") on `day`: the chosen envelope
 * divided by the days of the budget period containing `day`, else the measured median. `dailyRate` stays the past.
 */
export function projectionRate(d: BudgetData, day?: Day): ProjectionRate {
  if (!d.budget.provisionEnabled)
    return { rate: 0, active: false, source: 'none', reason: 'disabled' };
  const envelope = d.budget.untrackedMonthly;
  if (envelope !== undefined) {
    const at =
      day ?? sortCheckpoints(d.checkpoints).at(-1)?.date ?? startOfMonth(d.budget.startMonth);
    const p = d.budget.periodStartDay;
    return { rate: envelope / daysInPeriod(periodOf(at, p), p), active: true, source: 'chosen' };
  }
  const r = dailyRate(d);
  return {
    rate: r.rate,
    active: r.active,
    source: r.active ? 'measured' : 'none',
    reason: r.reason,
  };
}

/**
 * Chosen envelope spent per day in (after, until] (positive amounts): the envelope of each budget period is spread
 * uniformly over its days, like a variable item, so each full period totals exactly the envelope.
 */
export function envelopeDaily(
  d: BudgetData,
  after: Day,
  until: Day,
): { date: Day; amount: number }[] {
  const envelope = chosenEnvelope(d);
  const from = addDays(after, 1);
  if (envelope === undefined || envelope === 0 || from > until) return [];
  const p = d.budget.periodStartDay;
  const out: { date: Day; amount: number }[] = [];
  for (const m of periodsBetween(from, until, p)) {
    const start = periodStart(m, p);
    const end = periodEnd(m, p);
    const parts = Money.fromMinorUnits(envelope)
      .allocate(Array(daysInPeriod(m, p)).fill(1))
      .map((x) => x.minorUnits);
    for (
      let day = start < from ? from : start, k = diffDays(start, day);
      day <= end && day <= until;
      day = addDays(day, 1), k++
    )
      out.push({ date: day, amount: parts[k]! });
  }
  return out;
}

/** Untracked spending assumed by the projection in (after, until]: the chosen envelope, else the rounded measured rate. */
export function untrackedBetween(d: BudgetData, after: Day, until: Day): number {
  if (chosenEnvelope(d) !== undefined)
    return envelopeDaily(d, after, until).reduce((a, e) => a + e.amount, 0);
  return Math.round(dailyRate(d).rate * diffDays(after, until));
}
