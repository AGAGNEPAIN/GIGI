import { addDays, diffDays, startOfMonth, type Day, type Month } from './dates';
import { Money } from './money';
import { daysInPeriod, periodEnd, periodOf, periodStart, periodsBetween } from './periods';
import { dailyRate, effectiveCheckpoints, measures, sortCheckpoints, type Rate } from './untracked';
import type { BudgetData } from './types';

export interface ProjectionRate {
  /** Minor units per day (a float). */
  rate: number;
  /** Planned pace (envelope / days of the period) when the envelope is chosen, else `rate`; used for safety margins. */
  nominal: number;
  active: boolean;
  /** 'chosen' = the envelope set by the user; 'measured' = median of the past; 'none' = no provision. */
  source: 'chosen' | 'measured' | 'none';
  reason?: Rate['reason'];
}

/** The chosen monthly envelope when the provision is on and an amount was set. */
export function chosenEnvelope(d: BudgetData): number | undefined {
  return d.budget.provisionEnabled ? d.budget.untrackedMonthly : undefined;
}

/** Integer share of the envelope for each day of the budget period `month` (they add up to the envelope). */
function dayParts(envelope: number, month: Month, p: number): number[] {
  const n = daysInPeriod(month, p);
  if (envelope === 0) return Array(n).fill(0);
  return Money.fromMinorUnits(envelope)
    .allocate(Array(n).fill(1))
    .map((x) => x.minorUnits);
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** How the envelope of one period stands, as seen from the checkpoints up to `anchor`. */
interface Window {
  period: Month;
  start: Day;
  end: Day;
  parts: number[];
  /** First budgeted day: nothing is measured or budgeted before the first checkpoint. */
  from: Day;
  /** Last measured day. */
  measuredTo: Day;
  budget: number;
  spent: number;
  exceptional: number;
  /** Budget of the days after `measuredTo`. */
  nominal: number;
}

function windowOf(d: BudgetData, period: Month, anchor: Day): Window | undefined {
  const envelope = chosenEnvelope(d);
  if (envelope === undefined) return undefined;
  const cps = sortCheckpoints(d.checkpoints).filter((c) => c.date <= anchor);
  if (cps.length === 0) return undefined;
  const p = d.budget.periodStartDay;
  const start = periodStart(period, p);
  const end = periodEnd(period, p);
  const first = addDays(cps[0]!.date, 1);
  const from = first > start ? first : start;
  if (from > end) return undefined;
  const parts = dayParts(envelope, period, p);
  const kept = effectiveCheckpoints(cps);
  let spent = 0;
  for (const m of measures({ ...d, checkpoints: cps })) {
    const lo = m.from > addDays(start, -1) ? m.from : addDays(start, -1);
    const hi = m.to < end ? m.to : end;
    if (hi > lo) spent += (m.untracked * diffDays(lo, hi)) / m.days;
  }
  const last = kept.at(-1)!.date;
  const before = addDays(from, -1);
  const measuredTo = last > before ? last : before;
  const idx = (day: Day) => diffDays(start, day);
  return {
    period,
    start,
    end,
    parts,
    from,
    measuredTo,
    budget: sum(parts.slice(idx(from))),
    spent: Math.max(0, Math.round(spent)),
    exceptional: cps
      .filter((c) => c.date >= start && c.date <= end)
      .reduce((a, c) => a + (c.exceptional ?? 0), 0),
    nominal: sum(parts.slice(idx(measuredTo) + 1)),
  };
}

/** Envelope spent per day over the days after the last measured one (the period of the anchor). */
function futureParts(w: Window): { date: Day; amount: number }[] {
  const tail = w.parts.slice(diffDays(w.start, w.measuredTo) + 1);
  const total = Math.max(w.budget - w.spent, w.nominal);
  if (tail.length === 0) return [];
  const amounts =
    total === w.nominal
      ? tail
      : Money.fromMinorUnits(total)
          .allocate(w.nominal > 0 ? tail : tail.map(() => 1))
          .map((x) => x.minorUnits);
  return amounts.map((amount, i) => ({ date: addDays(w.measuredTo, i + 1), amount }));
}

/**
 * Chosen envelope spent per day in (after, until] (positive amounts). The period of `after` spends what is left of its
 * envelope (never less than the planned pace); later periods spend the whole envelope, spread uniformly over their days.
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
  const own = periodOf(after, p);
  const out: { date: Day; amount: number }[] = [];
  for (const m of periodsBetween(from, until, p)) {
    const w = m === own ? windowOf(d, m, after) : undefined;
    if (w) {
      for (const e of futureParts(w)) if (e.date > after && e.date <= until) out.push(e);
      continue;
    }
    const start = periodStart(m, p);
    const end = periodEnd(m, p);
    const parts = dayParts(envelope, m, p);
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

export interface EnvelopeStatus {
  period: Month;
  /** Envelope of the days from the first checkpoint to the end of the period. */
  budget: number;
  /** Spent in the period, from the measured intervals (rounded once, >= 0). */
  spent: number;
  /** Exceptional spending declared in the period (informational, not counted in `spent`). */
  exceptional: number;
  /** Left in the envelope at `asOf`; negative when over. */
  remaining: number;
  /** Date of the last measured balance. */
  asOf: Day;
  /** Days of the period after `day`. */
  daysLeft: number;
  /** What is left per day to the end of the period at `day` (0 when over). */
  perDay: number;
  /** Spent more than the planned pace at `asOf`. */
  aheadOfPace: boolean;
}

/** Position in the envelope of the period containing `day`; undefined without a chosen envelope or a checkpoint. */
export function envelopeStatus(d: BudgetData, day: Day): EnvelopeStatus | undefined {
  const p = d.budget.periodStartDay;
  const anchor = sortCheckpoints(d.checkpoints)
    .filter((c) => c.date <= day)
    .at(-1);
  if (!anchor) return undefined;
  const w = windowOf(d, periodOf(day, p), anchor.date);
  if (!w) return undefined;
  const remaining = w.budget - w.spent;
  const daysLeft = Math.max(0, diffDays(day, w.end));
  const span = diffDays(w.measuredTo, w.end);
  // Not measured yet: assume the remaining envelope is used at the planned pace.
  const today =
    remaining >= 0 && day > w.measuredTo && span > 0
      ? Math.round((remaining * daysLeft) / span)
      : remaining;
  const paced = sum(w.parts.slice(diffDays(w.start, w.from), diffDays(w.start, w.measuredTo) + 1));
  return {
    period: w.period,
    budget: w.budget,
    spent: w.spent,
    exceptional: w.exceptional,
    remaining,
    asOf: w.measuredTo,
    daysLeft,
    perDay: daysLeft > 0 ? Math.max(0, today) / daysLeft : 0,
    aheadOfPace: w.spent > paced,
  };
}

/**
 * The chosen envelope of the budget period `month` and what was spent in it, from every balance entered so far (a later
 * balance completes an interval that straddles the end of the period). Undefined without a chosen envelope, without a
 * balance, or when the period ended before the first balance. This is what closing a month freezes.
 */
export function periodLiving(
  d: BudgetData,
  month: Month,
): { budget: number; spent: number } | undefined {
  const last = sortCheckpoints(d.checkpoints).at(-1);
  if (!last) return undefined;
  const w = windowOf(d, month, last.date);
  return w ? { budget: w.budget, spent: w.spent } : undefined;
}

/**
 * Daily untracked-spending rate used to PROJECT (and to show as the "provision used") on `day`. With a chosen envelope:
 * what the projection spends per day over the rest of the period of `day`, else the measured median. `dailyRate` stays the past.
 */
export function projectionRate(d: BudgetData, day?: Day): ProjectionRate {
  if (!d.budget.provisionEnabled)
    return { rate: 0, nominal: 0, active: false, source: 'none', reason: 'disabled' };
  const envelope = d.budget.untrackedMonthly;
  if (envelope !== undefined) {
    const at =
      day ?? sortCheckpoints(d.checkpoints).at(-1)?.date ?? startOfMonth(d.budget.startMonth);
    const p = d.budget.periodStartDay;
    const period = periodOf(at, p);
    const nominal = envelope / daysInPeriod(period, p);
    const anchor = sortCheckpoints(d.checkpoints)
      .filter((c) => c.date <= at)
      .at(-1);
    const w =
      anchor && periodOf(anchor.date, p) === period ? windowOf(d, period, anchor.date) : undefined;
    const rest = w ? futureParts(w).filter((e) => e.date > at) : [];
    const paced = !w || w.budget - w.spent <= w.nominal;
    const rate =
      paced || rest.length === 0 ? nominal : sum(rest.map((e) => e.amount)) / rest.length;
    return { rate, nominal, active: true, source: 'chosen' };
  }
  const r = dailyRate(d);
  return {
    rate: r.rate,
    nominal: r.rate,
    active: r.active,
    source: r.active ? 'measured' : 'none',
    reason: r.reason,
  };
}
