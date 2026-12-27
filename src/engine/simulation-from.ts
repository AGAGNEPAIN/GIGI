import { addDays, addMonths, clampedDay, dayOfMonthOf, monthOf, type Day } from './dates';
import { Money } from './money';
import { projectionRate } from './envelope';
import {
  curve,
  lastPeriodEnd,
  latestCheckpoint,
  lowPoint,
  type Addition,
  type CurvePoint,
} from './projection';
import type { Purchase, Simulation, Verdict } from './simulation';
import { savingsPlanner } from './savings';
import type { BudgetData } from './types';

/** Last day of the curve that `simulate` works on (the end of the `months`-th budget period from the last balance). */
export function simulationEnd(d: BudgetData, months = 12): Day | undefined {
  const anchor = latestCheckpoint(d);
  return anchor ? lastPeriodEnd(d, anchor.date, months) : undefined;
}

/** The day the purchase is really counted on: a date on or before the last balance moves to the next day. */
export function effectivePurchaseDate(d: BudgetData, date: Day): Day | undefined {
  const anchor = latestCheckpoint(d);
  if (!anchor) return undefined;
  return date <= anchor.date ? addDays(anchor.date, 1) : date;
}

export function additionsFor(p: Purchase, date: Day, last: Day): Addition[] {
  const day = dayOfMonthOf(date);
  const dates: Day[] = [];
  const count =
    p.mode === 'once'
      ? 1
      : p.mode === 'spread'
        ? (p.installments ?? 1)
        : (p.installments ?? Infinity);
  for (let i = 0; i < count; i++) {
    const x = i === 0 ? date : clampedDay(addMonths(monthOf(date), i), day);
    if (x > last) break;
    dates.push(x);
  }
  const amounts =
    p.mode === 'spread'
      ? Money.fromMinorUnits(p.amount)
          .allocate(Array(p.installments ?? 1).fill(1))
          .map((m) => m.minorUnits)
      : dates.map(() => p.amount);
  return dates.map((x, i) => ({ date: x, amount: -amounts[i]! }));
}

export function apply(without: CurvePoint[], additions: Addition[]): CurvePoint[] {
  const byDay = new Map<Day, number>();
  for (const a of additions) byDay.set(a.date, (byDay.get(a.date) ?? 0) + a.amount);
  let cumulative = 0;
  return without.map((p) => {
    cumulative += byDay.get(p.date) ?? 0;
    return { date: p.date, balance: p.balance + cumulative };
  });
}

/** The verdict and the lowest point of a curve that already counts the purchase, looking from `from` on. */
export function judge(
  d: BudgetData,
  withPurchase: CurvePoint[],
  from: Day,
): { verdict: Verdict; low: CurvePoint } {
  const { minBalance, overdraft } = d.budget;
  const margin = 3 * Math.round(projectionRate(d, from).nominal); // "tight": less than 3 days of untracked spending above the minimum
  const low = lowPoint(withPurchase.filter((p) => p.date >= from));
  const verdict: Verdict =
    low.balance < minBalance - overdraft
      ? 'no'
      : low.balance < minBalance + margin
        ? 'tight'
        : 'yes';
  return { verdict, low };
}

/**
 * "Can I afford it?" like `simulate`, but the verdict, the lowest point and the suggested date only look at days from
 * the purchase on: a dip that is already in the forecast before the purchase says nothing about the purchase.
 * The purchase must not be dated after the last day of the curve (the caller checks with `simulationEnd`).
 */
export function simulateFromPurchase(
  d: BudgetData,
  purchase: Purchase,
  horizonMonths = 12,
): Simulation {
  const anchor = latestCheckpoint(d);
  if (!anchor) throw new Error('simulate: no checkpoint');
  if (!Number.isSafeInteger(purchase.amount) || purchase.amount <= 0)
    throw new RangeError('simulate: amount must be a positive integer');
  if (!Number.isInteger(horizonMonths) || horizonMonths < 1)
    throw new RangeError('simulate: horizonMonths must be an integer >= 1');
  if (
    purchase.installments !== undefined &&
    (!Number.isInteger(purchase.installments) || purchase.installments < 1)
  )
    throw new RangeError('simulate: installments must be an integer >= 1');
  const without = curve(d, horizonMonths);
  const last = without.at(-1)!.date;
  const effectiveDate = effectivePurchaseDate(d, purchase.date)!;
  if (effectiveDate > last) throw new RangeError('simulate: purchase after the last day');
  const planner = savingsPlanner(d, last);
  const curveFor = (day: Day) => {
    const additions = additionsFor(purchase, day, last);
    return planner?.curve(additions) ?? apply(without, additions);
  };
  const withPurchase = curveFor(effectiveDate);
  const r = projectionRate(d, effectiveDate);
  const rate = Math.round(r.rate);
  const { verdict, low } = judge(d, withPurchase, effectiveDate);
  const { minBalance } = d.budget;
  const from = (c: CurvePoint[], day: Day) => c.filter((p) => p.date >= day);

  let suggestedDate: Day | undefined;
  if (verdict === 'no') {
    for (let day = addDays(effectiveDate, 1); day <= last; day = addDays(day, 1)) {
      const candidate = from(curveFor(day), day);
      if (lowPoint(candidate).balance >= minBalance) {
        suggestedDate = day;
        break;
      }
    }
  }
  return {
    verdict,
    lowPoint: low,
    lowPointWithout: lowPoint(from(without, effectiveDate)),
    curveWith: withPurchase,
    curveWithout: without,
    dailyRate: rate,
    provisionMissing: !r.active,
    effectiveDate,
    suggestedDate,
    savingsCut: planner?.cut(additionsFor(purchase, effectiveDate, last)) ?? 0,
  };
}
