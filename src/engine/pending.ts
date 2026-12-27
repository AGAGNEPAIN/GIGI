import { sortCheckpoints } from './checkpoints';
import { addDays, type Day } from './dates';
import { plannedOccurrences } from './recurrence';
import { keepAdjustedSavings } from './savings';
import type { BudgetData, Nature } from './types';
import { effectiveItems } from './variants';

/** Days before a balance in which a planned operation may still be missing from it: a week-end and a bank holiday. */
export const LATE_DAYS = 3;

export interface AwaitedOperation {
  itemId: string;
  label: string;
  /** Planned date. */
  date: Day;
  /** Minor units, > 0. */
  amount: number;
  nature: Exclude<Nature, 'reimbursement'>;
}

/**
 * The dated operations that a balance taken on `day` may not include yet: planned in the last days, after the balance
 * before it, plus the ones that were still missing from that balance. Variable amounts have no date and are left out;
 * an expected reimbursement follows its expense. `editingId` is the balance being edited, ignored here.
 */
export function awaitedOperations(d: BudgetData, day: Day, editingId?: string): AwaitedOperation[] {
  const checkpoints = d.checkpoints.filter((c) => c.date < day && c.id !== editingId);
  const previous = sortCheckpoints(checkpoints).at(-1);
  const past = keepAdjustedSavings({ ...d, checkpoints }, day);
  const recent = plannedOccurrences(past, addDays(day, -LATE_DAYS), day).filter(
    (o) => previous === undefined || (o.date !== undefined && o.date > previous.date),
  );
  const missing = (previous?.pending ?? []).flatMap((p) =>
    plannedOccurrences(past, p.date, p.date).filter((o) => o.itemId === p.itemId),
  );
  const labels = new Map([...effectiveItems(d), ...d.incomes].map((x) => [x.id, x.label]));
  return [...missing, ...recent]
    .flatMap(({ itemId, date, amount, nature }) =>
      date === undefined || nature === 'reimbursement' || amount <= 0
        ? []
        : [{ itemId, label: labels.get(itemId) ?? itemId, date, amount, nature }],
    )
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : b.amount - a.amount));
}
