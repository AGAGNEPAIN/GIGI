import { addDays, addMonths, clampedDay, dayOfMonthOf, monthOf, type Day } from './dates';
import { Money } from './money';
import { projectionRate } from './envelope';
import { curve, latestCheckpoint, lowPoint, type Addition, type CurvePoint } from './projection';
import { savingsPlanner } from './savings';
import type { BudgetData } from './types';

export interface Purchase {
  /** Positive amount, in minor units. */
  amount: number;
  date: Day;
  /** once; recurring (subscription: `installments` or open-ended); spread (the total split over `installments`). */
  mode: 'once' | 'recurring' | 'spread';
  installments?: number;
}

export type Verdict = 'yes' | 'tight' | 'no';

export interface Simulation {
  verdict: Verdict;
  lowPoint: CurvePoint;
  lowPointWithout: CurvePoint;
  curveWith: CurvePoint[];
  curveWithout: CurvePoint[];
  /** Provision used, in minor units per day (rounded once). */
  dailyRate: number;
  provisionMissing: boolean;
  /** Date actually simulated (a purchase dated before the last balance is moved to the next day). */
  effectiveDate: Day;
  /** If "no": first date from which the purchase fits without dropping below the safety minimum. */
  suggestedDate?: Day;
  /** How much less the adjustable savings would put aside over the forecast because of the purchase (>= 0). */
  savingsCut: number;
}

function additionsFor(p: Purchase, date: Day, last: Day): Addition[] {
  const day = dayOfMonthOf(date);
  const dates: Day[] = [];
  const count =
    p.mode === 'once'
      ? 1
      : p.mode === 'spread'
        ? (p.installments ?? 1)
        : (p.installments ?? Infinity);
  for (let i = 0; i < count; i++) {
    const d = i === 0 ? date : clampedDay(addMonths(monthOf(date), i), day);
    if (d > last) break;
    dates.push(d);
  }
  const amounts =
    p.mode === 'spread'
      ? Money.fromMinorUnits(p.amount)
          .allocate(Array(p.installments ?? 1).fill(1))
          .map((m) => m.minorUnits)
      : dates.map(() => p.amount);
  return dates.map((d, i) => ({ date: d, amount: -amounts[i]! }));
}

function apply(without: CurvePoint[], additions: Addition[]): CurvePoint[] {
  const byDay = new Map<Day, number>();
  for (const a of additions) byDay.set(a.date, (byDay.get(a.date) ?? 0) + a.amount);
  let cumulative = 0;
  return without.map((p) => {
    cumulative += byDay.get(p.date) ?? 0;
    return { date: p.date, balance: p.balance + cumulative };
  });
}

/** "Can I afford it?": a throwaway scenario, nothing is saved. */
export function simulate(d: BudgetData, purchase: Purchase, horizonMonths = 12): Simulation {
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
  const effectiveDate = purchase.date <= anchor.date ? addDays(anchor.date, 1) : purchase.date;
  const planner = savingsPlanner(d, last);
  const curveFor = (day: Day) => {
    const additions = additionsFor(purchase, day, last);
    return planner?.curve(additions) ?? apply(without, additions);
  };
  const withPurchase = curveFor(effectiveDate);
  const r = projectionRate(d, effectiveDate);
  const rate = Math.round(r.rate);
  const { minBalance, overdraft } = d.budget;
  const margin = 3 * Math.round(r.nominal); // "tight": less than 3 days of untracked spending above the minimum
  const low = lowPoint(withPurchase);
  const verdict: Verdict =
    low.balance < minBalance - overdraft
      ? 'no'
      : low.balance < minBalance + margin
        ? 'tight'
        : 'yes';

  let suggestedDate: Day | undefined;
  if (verdict === 'no') {
    for (let day = addDays(effectiveDate, 1); day <= last; day = addDays(day, 1)) {
      if (lowPoint(curveFor(day)).balance >= minBalance) {
        suggestedDate = day;
        break;
      }
    }
  }
  return {
    verdict,
    lowPoint: low,
    lowPointWithout: lowPoint(without),
    curveWith: withPurchase,
    curveWithout: without,
    dailyRate: rate,
    provisionMissing: !r.active,
    effectiveDate,
    suggestedDate,
    savingsCut: planner?.cut(additionsFor(purchase, effectiveDate, last)) ?? 0,
  };
}
