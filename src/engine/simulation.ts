import { addDays, type Day, type Month } from './dates';
import {
  leftWith,
  livingNow,
  monthLiving,
  monthsAhead,
  monthsLater,
  payingMonth,
  payMonthEnd,
  payMonthStart,
  type LivingNow,
  type Payment,
} from './living';
import { Money } from './money';
import { latestCheckpoint } from './projection';
import type { BudgetData } from './types';

export interface Purchase {
  /** Positive amount, in minor units. */
  amount: number;
  date: Day;
  /** once; recurring (every month, open-ended); spread (the total split over `installments`). */
  mode: 'once' | 'recurring' | 'spread';
  installments?: number;
}

/** `no` only when money is missing even if nothing else is spent. */
export type Verdict = 'yes' | 'no';

/** What is left to live on without and with the purchase. */
export interface LivingChange {
  before: number;
  after: number;
  /** What the purchase costs over that time, and in how many payments. */
  cost: number;
  payments: number;
}

export interface Simulation {
  verdict: Verdict;
  /** Date actually simulated (a purchase dated up to the last balance is moved to the next day). */
  effectiveDate: Day;
  now: LivingNow;
  /** Before the next pay; absent when nothing is paid by then. */
  current?: LivingChange;
  /** The months after it in which something is paid. */
  months: (LivingChange & { month: Month })[];
}

/** Most monthly installments an advice proposes. */
export const MAX_ADVICE_INSTALLMENTS = 12;

/** Last day a purchase can be simulated on; undefined without a balance. */
export function simulationEnd(d: BudgetData, today: Day): Day | undefined {
  const now = livingNow(d, today);
  if (!now) return undefined;
  const last = monthsAhead(d, now).at(-1);
  return last ? payMonthEnd(now, last.month) : now.until;
}

/** The day the purchase is really counted on: a date on or before the last balance moves to the next day. */
export function effectivePurchaseDate(d: BudgetData, date: Day): Day | undefined {
  const anchor = latestCheckpoint(d);
  if (!anchor) return undefined;
  return date <= anchor.date ? addDays(anchor.date, 1) : date;
}

/** The payments of a purchase made on `date`; an open-ended one stops at `last`. */
function paymentsOf(p: Purchase, date: Day, last: Day): Payment[] {
  if (p.mode === 'once') return [{ date, amount: p.amount }];
  if (p.mode === 'spread')
    return Money.fromMinorUnits(p.amount)
      .allocate(Array<number>(p.installments ?? 1).fill(1))
      .map((m, i) => ({ date: monthsLater(date, i), amount: m.minorUnits }));
  const out: Payment[] = [];
  for (let i = 0, day = date; day <= last; day = monthsLater(date, ++i))
    out.push({ date: day, amount: p.amount });
  return out;
}

function run(d: BudgetData, now: LivingNow, last: Day, purchase: Purchase, date: Day): Simulation {
  const payments = paymentsOf(purchase, date, last);
  const early = payments.filter((p) => p.date <= now.until);
  const byMonth = new Map<Month, Payment[]>();
  for (const p of payments) {
    const month = payingMonth(now, p.date);
    if (month !== undefined) byMonth.set(month, [...(byMonth.get(month) ?? []), p]);
  }
  const costOf = (list: Payment[]) => ({
    cost: list.reduce((sum, p) => sum + p.amount, 0),
    payments: list.length,
  });
  const current =
    early.length === 0
      ? undefined
      : { before: now.left, after: leftWith(d, now, early), ...costOf(early) };
  const months = [...byMonth].map(([month, paid]) => {
    const { left } = monthLiving(d, now, month);
    const cost = costOf(paid);
    return { month, before: left, after: left - cost.cost, ...cost };
  });
  const short = (current?.after ?? 0) < 0 || months.some((m) => m.after < 0);
  return { verdict: short ? 'no' : 'yes', effectiveDate: date, now, current, months };
}

/**
 * "Can I afford it?": a throwaway scenario, nothing is saved. Undefined without a balance, or when the purchase is
 * dated after the months looked at.
 */
export function simulate(d: BudgetData, purchase: Purchase, today: Day): Simulation | undefined {
  if (!Number.isSafeInteger(purchase.amount) || purchase.amount <= 0)
    throw new RangeError('simulate: amount must be a positive integer');
  const { installments } = purchase;
  if (installments !== undefined && (!Number.isInteger(installments) || installments < 1))
    throw new RangeError('simulate: installments must be an integer >= 1');
  const now = livingNow(d, today);
  const last = simulationEnd(d, today);
  const date = effectivePurchaseDate(d, purchase.date);
  if (!now || last === undefined || date === undefined || date > last) return undefined;
  return run(d, now, last, purchase, date);
}

export interface Advice {
  /** `spread`: split the purchase in more installments. `later`: make the same purchase on a later day. */
  kind: 'spread' | 'later';
  /** The purchase to simulate instead of the asked one (same amount). */
  purchase: Purchase;
  installments?: number;
  /** `later`: a pay day. */
  date?: Day;
}

/**
 * Ways to make a refused purchase pass, nothing for a monthly expense: the earliest pay that covers it, then the fewest installments (2 to 12, more than now).
 */
export function purchaseAdvice(d: BudgetData, purchase: Purchase, today: Day): Advice[] {
  if (purchase.mode === 'recurring') return [];
  const asked = simulate(d, purchase, today);
  const last = simulationEnd(d, today);
  if (!asked || asked.verdict === 'yes' || last === undefined) return [];
  const { now, effectiveDate } = asked;
  const passes = (p: Purchase, date: Day) => run(d, now, last, p, date).verdict === 'yes';
  const out: Advice[] = [];

  for (const { month } of monthsAhead(d, now)) {
    const date = payMonthStart(now, month);
    if (date <= effectiveDate || !passes(purchase, date)) continue;
    out.push({ kind: 'later', purchase: { ...purchase, date }, date });
    break;
  }

  const more = purchase.mode === 'spread' ? (purchase.installments ?? 1) + 1 : 2;
  for (let n = more; n <= MAX_ADVICE_INSTALLMENTS; n++) {
    const p: Purchase = { ...purchase, mode: 'spread', installments: n };
    if (!passes(p, effectiveDate)) continue;
    out.push({ kind: 'spread', purchase: p, installments: n });
    break;
  }
  return out;
}

/**
 * The largest one-off purchase on `date` that gives "yes" (minor units); undefined when none does, without a balance,
 * or when `date` is after the months looked at.
 */
export function maxAffordableAmount(d: BudgetData, date: Day, today: Day): number | undefined {
  const probe = simulate(d, { amount: 1, date, mode: 'once' }, today);
  const change = probe?.current ?? probe?.months[0];
  if (!probe || !change || probe.verdict === 'no') return undefined;
  if (!probe.current) return change.before;
  // Before the next pay, a small income may come after the lowest day: look for the largest amount that passes.
  let low = 1;
  let high = change.before + probe.now.income + 1;
  const passes = (amount: number) =>
    leftWith(d, probe.now, [{ date: probe.effectiveDate, amount }]) >= 0;
  while (passes(high)) high *= 2;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (passes(middle)) low = middle;
    else high = middle;
  }
  return low;
}
