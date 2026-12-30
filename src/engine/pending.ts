import { sortCheckpoints } from './checkpoints';
import { addDays, endOfMonth, monthOf, addMonths, startOfMonth, type Day } from './dates';
import { earliestDate, heldBy } from './pay';
import { arrivalOf, payOf, plannedDates, plannedOccurrences, varies } from './recurrence';
import type { Arrival, BudgetData, Nature, PendingOperation } from './types';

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
  /** An income without a fixed day that nobody said had arrived. */
  unconfirmed?: boolean;
  /** Paid with that income: it can only be there when the income is. */
  payWith?: string;
  /** Said to be still to pay when its income arrived. */
  waiting?: boolean;
}

/**
 * The dated operations that a balance taken on `day` may not include yet: planned in the last days, after the balance
 * before it, plus the ones that were still missing from that balance. An expected reimbursement follows its expense.
 * An income without a fixed day is asked about, with what is paid with it, from the first day it can arrive on.
 * `editingId` is the balance being edited, ignored here.
 */
export function awaitedOperations(d: BudgetData, day: Day, editingId?: string): AwaitedOperation[] {
  const checkpoints = d.checkpoints.filter((c) => c.date < day && c.id !== editingId);
  const previous = sortCheckpoints(checkpoints).at(-1);
  const past = { ...d, checkpoints };
  const oldest = addDays(day, -LATE_DAYS);
  const items = new Map(d.items.map((i) => [i.id, i]));
  const incomes = new Map(d.incomes.map((i) => [i.id, i]));
  /** The income without a fixed day that decides when this operation happens. */
  const payFor = (itemId: string) => {
    const item = items.get(itemId);
    const pay = item ? payOf(d, item) : incomes.get(itemId);
    return pay && varies(pay) ? pay : undefined;
  };
  const planned = (date: Day, flags: (itemId: string) => Partial<AwaitedOperation> | undefined) =>
    plannedOccurrences(past, date, date).flatMap(({ itemId, date, amount, nature }) => {
      const flag = flags(itemId);
      if (!flag || nature === 'reimbursement' || amount <= 0) return [];
      const label = (items.get(itemId) ?? incomes.get(itemId))?.label ?? itemId;
      return [{ itemId, label, date, amount, nature, ...flag }];
    });
  const byDate = (a: AwaitedOperation, b: AwaitedOperation) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : b.amount - a.amount;

  const out: AwaitedOperation[] = [];
  for (const p of previous?.pending ?? [])
    out.push(...planned(p.date, (id) => (id === p.itemId && !payFor(id) ? {} : undefined)));
  for (let date = oldest; date <= day; date = addDays(date, 1))
    if (previous === undefined || date > previous.date)
      out.push(...planned(date, (id) => (payFor(id) ? undefined : {})));
  out.sort(byDate);

  const held = (itemId: string, due: Day) =>
    previous !== undefined && heldBy(past, itemId, due, previous.date);
  for (const pay of d.incomes.filter(varies)) {
    for (const a of d.arrivals ?? []) {
      if (a.incomeId !== pay.id || a.date > day || !a.waiting?.length) continue;
      const due = plannedDates(pay, startOfMonth(a.month), endOfMonth(a.month))[0];
      if (due !== undefined)
        out.push(
          ...planned(due, (id) =>
            a.waiting!.includes(id) && !held(id, due) ? { waiting: true } : undefined,
          ),
        );
    }
    const due = plannedDates(
      pay,
      startOfMonth(addMonths(monthOf(day), -1)),
      endOfMonth(addMonths(monthOf(day), 1)),
    )
      .filter((x) => earliestDate(pay, x) <= day)
      .at(-1);
    if (due === undefined || arrivalOf(d, pay.id, monthOf(due)) || held(pay.id, due)) continue;
    if (previous === undefined && due < oldest) continue;
    const asked = planned(due, (id) =>
      id === pay.id
        ? { unconfirmed: true }
        : payFor(id)?.id === pay.id
          ? { payWith: pay.id }
          : undefined,
    );
    // The income first: what is paid with it depends on it.
    if (asked.some((o) => o.unconfirmed))
      out.push(...asked.filter((o) => o.unconfirmed), ...asked.filter((o) => o.payWith));
  }
  return out;
}

/**
 * The budget once a balance says what it holds: an income without a fixed day that was asked about and is not in
 * `pending` has arrived, at the latest on the day of the balance. Nothing changes when the question was not asked
 * (`pending` absent).
 */
export function withArrivals(
  d: BudgetData,
  day: Day,
  pending: PendingOperation[] | undefined,
  editingId?: string,
): BudgetData {
  if (pending === undefined) return d;
  const missing = (o: { itemId: string; date: Day }) =>
    pending.some((p) => p.itemId === o.itemId && p.date === o.date);
  const awaited = awaitedOperations(d, day, editingId);
  const arrived = awaited
    .filter((o) => o.unconfirmed && !missing(o))
    .map((o): Arrival => {
      const waiting = awaited.filter((x) => x.payWith === o.itemId && missing(x));
      return {
        incomeId: o.itemId,
        month: monthOf(o.date),
        date: day,
        ...(waiting.length > 0 ? { waiting: waiting.map((x) => x.itemId) } : {}),
      };
    });
  return arrived.length === 0 ? d : { ...d, arrivals: [...(d.arrivals ?? []), ...arrived] };
}
