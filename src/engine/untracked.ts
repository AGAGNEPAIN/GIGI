import { sortCheckpoints } from './checkpoints';
import { diffDays, shiftMonths, type Day } from './dates';
import { flowBetween } from './recurrence';
import type { BudgetData, Checkpoint, PendingOperation } from './types';

export { sortCheckpoints } from './checkpoints';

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

/**
 * Guard rail on entry: is the balance plausible? (more than 3 times the median measured rate asks for confirmation)
 * `pending` lists the planned operations this balance does not include yet: they are not expected in it.
 */
export function assessBalance(
  d: BudgetData,
  date: Day,
  amount: number,
  exceptional = 0,
  pending: PendingOperation[] = [],
): BalanceAssessment {
  const prev = sortCheckpoints(d.checkpoints)
    .filter((p) => p.date < date)
    .at(-1);
  if (!prev) return { state: 'first', entered: amount };
  const days = diffDays(prev.date, date);
  const entered: BudgetData =
    pending.length === 0
      ? d
      : { ...d, checkpoints: [...d.checkpoints, { id: '', date, amount, pending }] };
  const expected = expectedBalance(entered, prev.date, prev.amount, date);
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
