import { addDays, diffDays, type Day } from './dates';
import { periodEnd, periodOf } from './periods';
import { chosenEnvelope, envelopeDaily } from './envelope';
import { balanceAt, curve, latestCheckpoint, lowPoint, type CurvePoint } from './projection';
import { flowBetween, occurrencesBetween } from './recurrence';
import { withAdjustedSavings } from './savings';
import type { BudgetData, Scenario } from './types';
import { dailyRate } from './untracked';
import { applyScenario, effectiveItems } from './variants';

export interface Upcoming {
  date: Day;
  itemId: string;
  label: string;
  /** Negative: money out. */
  amount: number;
}

export interface TodayView {
  /** Projected balance of today (or of the last checkpoint when it is dated later). */
  current: CurvePoint;
  /** Balance on the last day of the budget period containing today (the day before the next period starts). */
  endOfMonth: CurvePoint;
  /** Low point between now and the next income. */
  lowPoint: CurvePoint;
  nextIncome?: Day;
  /** Last day looked at for the low point: the day before the next income, else the end of the forecast. */
  until: Day;
  upcoming: Upcoming[];
}

/**
 * Day-to-day spending the forecast already counts in (after, until]: the variable budgets (net of the share paid back)
 * and the untracked spending (chosen envelope or measured rate), exactly as the curve takes them.
 */
export function plannedSpending(
  d: BudgetData,
  after: Day,
  until: Day,
): { variable: number; untracked: number } {
  const anchor = latestCheckpoint(d);
  const variableOnly = {
    ...d,
    incomes: [],
    items: d.items.filter((i) => i.type === 'variable'),
  };
  const variable = -flowBetween(variableOnly, after, until).net + 0;
  if (!anchor || until <= after) return { variable, untracked: 0 };
  if (chosenEnvelope(d) !== undefined)
    return {
      variable,
      untracked: envelopeDaily(d, anchor.date, until)
        .filter((e) => e.date > after)
        .reduce((sum, e) => sum + e.amount, 0),
    };
  const { rate } = dailyRate(d);
  const upTo = (day: Day) => Math.round(rate * diffDays(anchor.date, day));
  return { variable, untracked: upTo(until) - upTo(after) };
}

export function todayView(d: BudgetData, requested: Day, count = 5): TodayView | undefined {
  const anchor = latestCheckpoint(d);
  if (!anchor) return undefined;
  // Occurrences dated up to the checkpoint day are already in the entered balance.
  const date = requested > anchor.date ? requested : anchor.date;
  const c = curve(d, 13).filter((p) => p.date >= date);
  if (c.length === 0) return undefined;
  const horizon = c.at(-1)!.date;
  const occ = occurrencesBetween(withAdjustedSavings(d, horizon), addDays(date, 1), horizon);
  const nextIncome = occ
    .filter((o) => o.nature === 'income' && o.date !== undefined)
    .map((o) => o.date!)
    .sort()[0];
  const until = nextIncome ? addDays(nextIncome, -1) : horizon;
  const low = lowPoint(c.filter((p) => p.date <= until));
  const labels = new Map(effectiveItems(d).map((p) => [p.id, p.label]));
  const upcoming = occ
    .filter((o) => (o.nature === 'expense' || o.nature === 'savings') && o.date !== undefined)
    // Nothing to set aside that month: not a payment to come.
    .filter((o) => o.nature !== 'savings' || o.amount > 0)
    .sort((a, b) => (a.date! < b.date! ? -1 : 1))
    .slice(0, count)
    .map((o) => ({
      date: o.date!,
      itemId: o.itemId,
      label: labels.get(o.itemId) ?? o.itemId,
      amount: -o.amount,
    }));
  const p = d.budget.periodStartDay;
  const end = periodEnd(periodOf(date, p), p);
  return {
    current: c[0]!,
    endOfMonth: { date: end, balance: balanceAt(d, end) },
    lowPoint: low,
    nextIncome,
    until,
    upcoming,
  };
}

/** Low point of each scenario over `months` months (the original budget is untouched). */
export function compareScenarios(
  d: BudgetData,
  scenarios: Scenario[],
  months = 12,
): { id: string; name: string; lowPoint?: CurvePoint }[] {
  return scenarios.map((s) => {
    const c = curve(applyScenario(d, s), months);
    return { id: s.id, name: s.name, lowPoint: c.length > 0 ? lowPoint(c) : undefined };
  });
}
