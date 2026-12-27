import { addDays, shiftMonths, type Day } from './dates';
import { projectionRate } from './envelope';
import { curve, lowPoint } from './projection';
import type { Purchase, Verdict } from './simulation';
import {
  additionsFor,
  apply,
  effectivePurchaseDate,
  judge,
  simulationEnd,
} from './simulation-from';
import { savingsPlanner } from './savings';
import type { BudgetData } from './types';

/** Most monthly installments an advice proposes. */
export const MAX_ADVICE_INSTALLMENTS = 12;
/** How far ahead (in months) the earliest passing date is looked for. */
export const ADVICE_DATE_MONTHS = 12;

export interface Advice {
  /** `spread`: split the purchase in more installments. `later`: make the same purchase on a later day. */
  kind: 'spread' | 'later';
  /** The purchase to simulate instead of the asked one (same amount). */
  purchase: Purchase;
  /** The verdict this alternative gives, always better than the asked purchase's. */
  verdict: Verdict;
  installments?: number;
  date?: Day;
}

const RANK: Record<Verdict, number> = { no: 0, tight: 1, yes: 2 };

/** Day of the last payment of a purchase counted from `date`. */
function lastPayment(p: Purchase, date: Day): Day {
  const count = p.mode === 'spread' ? (p.installments ?? 1) : 1;
  return count <= 1 ? date : shiftMonths(date, count - 1);
}

/**
 * Concrete ways to make a purchase pass, using the same calculation as the verdict (`simulateFromPurchase`).
 * Nothing when the verdict is already "yes", when there is no balance, when the purchase is out of the forecast, or
 * for a monthly (open-ended) expense. Otherwise, in this order:
 * - `spread` (one-off or already spread purchase): the fewest monthly installments (2 to 12, more than now) that give
 *   "yes", or, when none does and the verdict is "no", the fewest that give "tight";
 * - `later` (one-off or spread): the earliest day, within a year, on which the same purchase gives "yes".
 */
export function purchaseAdvice(d: BudgetData, purchase: Purchase, horizonMonths = 12): Advice[] {
  if (purchase.mode === 'recurring') return [];
  if (!Number.isSafeInteger(purchase.amount) || purchase.amount <= 0) return [];
  const last = simulationEnd(d, horizonMonths);
  const effective = effectivePurchaseDate(d, purchase.date);
  if (last === undefined || effective === undefined || effective > last) return [];
  if (lastPayment(purchase, effective) > last) return [];
  const without = curve(d, horizonMonths);
  const planner = savingsPlanner(d, last);
  const judgeOf = (p: Purchase, date: Day): Verdict => {
    const additions = additionsFor(p, date, last);
    return judge(d, planner?.curve(additions) ?? apply(without, additions), date).verdict;
  };

  const current = judgeOf(purchase, effective);
  if (current === 'yes') return [];
  const result: Advice[] = [];

  // Fewer installments never help: look from one more than now (2 for a one-off purchase).
  const first = purchase.mode === 'spread' ? (purchase.installments ?? 1) + 1 : 2;
  let tightFallback: Advice | undefined;
  for (let n = first; n <= MAX_ADVICE_INSTALLMENTS; n++) {
    const p: Purchase = { ...purchase, mode: 'spread', installments: n };
    if (lastPayment(p, effective) > last) break;
    const verdict = judgeOf(p, effective);
    if (verdict === 'yes') {
      result.push({ kind: 'spread', purchase: p, verdict, installments: n });
      tightFallback = undefined;
      break;
    }
    if (verdict === 'tight' && current === 'no' && !tightFallback)
      tightFallback = { kind: 'spread', purchase: p, verdict, installments: n };
  }
  if (tightFallback) result.push(tightFallback);

  const scanEnd = shiftMonths(effective, ADVICE_DATE_MONTHS);
  for (let day = addDays(effective, 1); day <= last && day <= scanEnd; day = addDays(day, 1)) {
    if (lastPayment(purchase, day) > last) break;
    if (judgeOf(purchase, day) === 'yes') {
      result.push({
        kind: 'later',
        purchase: { ...purchase, date: day },
        verdict: 'yes',
        date: day,
      });
      break;
    }
  }
  return result.filter((a) => RANK[a.verdict] > RANK[current]);
}

/**
 * The largest one-off purchase on `date` that still gives "yes" (minor units), or undefined when none does, without a
 * balance, or when `date` is out of the forecast. A one-off purchase lowers every point from its day on by its amount,
 * so the room is the lowest point from that day minus the minimum balance and the "tight" margin (the rule of `judge`).
 */
export function maxAffordableAmount(
  d: BudgetData,
  date: Day,
  horizonMonths = 12,
): number | undefined {
  const last = simulationEnd(d, horizonMonths);
  const effective = effectivePurchaseDate(d, date);
  if (last === undefined || effective === undefined || effective > last) return undefined;
  const from = curve(d, horizonMonths).filter((p) => p.date >= effective);
  if (from.length === 0) return undefined;
  const margin = 3 * Math.round(projectionRate(d, effective).nominal);
  const room = lowPoint(from).balance - d.budget.minBalance - margin;
  if (room <= 0) return undefined;
  const planner = savingsPlanner(d, last);
  if (!planner) return room;
  // Adjustable savings give way to a purchase: look for the largest amount that still passes.
  const passes = (amount: number) =>
    lowPoint(
      planner.curve([{ date: effective, amount: -amount }]).filter((p) => p.date >= effective),
    ).balance >=
    d.budget.minBalance + margin;
  let lo = room;
  let hi = room + planner.total + 1;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (passes(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}
