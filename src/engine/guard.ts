import { fixedChargesPerMonth, typicalIncome } from './checks';
import { sortCheckpoints } from './checkpoints';
import { diffDays, type Day } from './dates';
import { withArrivals } from './pending';
import { expectedBalance } from './projection';
import type { BudgetData, PendingOperation } from './types';

export type BalanceState = 'first' | 'consistent' | 'unusual';

export interface BalanceAssessment {
  state: BalanceState;
  entered: number;
  /** The balance if nothing but the dated operations had moved it. */
  expected?: number;
  days?: number;
}

const MONTH_DAYS = 30;

/**
 * Typing mistake guard: a balance is unusual when its gap with the dated operations is more than all the money there
 * was to live on since the balance before it (the usual income less the fixed charges, over a month at least).
 * `pending` lists the planned operations this balance does not include yet: they are not expected in it. An income without
 * a fixed day that is not in the list is there.
 */
export function assessBalance(
  d: BudgetData,
  date: Day,
  amount: number,
  pending?: PendingOperation[],
): BalanceAssessment {
  const previous = sortCheckpoints(d.checkpoints)
    .filter((p) => p.date < date)
    .at(-1);
  if (!previous) return { state: 'first', entered: amount };
  const days = diffDays(previous.date, date);
  const known = withArrivals(d, date, pending);
  const entered: BudgetData = !pending?.length
    ? known
    : { ...known, checkpoints: [...d.checkpoints, { id: '', date, amount, pending }] };
  const expected = expectedBalance(entered, previous.date, previous.amount, date);
  const perMonth = typicalIncome(d) - fixedChargesPerMonth(d);
  const room = perMonth * Math.max(1, days / MONTH_DAYS);
  const unusual = perMonth > 0 && Math.abs(expected - amount) > room;
  return { state: unusual ? 'unusual' : 'consistent', entered: amount, expected, days };
}
