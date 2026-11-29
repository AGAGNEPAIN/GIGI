import { addDays, addMonths, diffDays, endOfMonth, monthOf, type Day, type Month } from './dates';
import { dailyRate, sortCheckpoints } from './untracked';
import { dailyFlows, flowBetween } from './recurrence';
import type { BudgetData, Checkpoint } from './types';

export interface CurvePoint {
  date: Day;
  balance: number;
}

export interface Addition {
  date: Day;
  /** Signed. */
  amount: number;
}

/** Latest checkpoint overall, or the latest one on or before `day`. */
export function latestCheckpoint(d: BudgetData, day?: Day): Checkpoint | undefined {
  const cps = sortCheckpoints(d.checkpoints);
  return (day === undefined ? cps : cps.filter((p) => p.date <= day)).at(-1);
}

/** Day-by-day curve from the latest checkpoint to `until` (§7.3 to §7.5). */
export function project(
  d: BudgetData,
  until: Day,
  opts: { withoutProvision?: boolean; additions?: Addition[] } = {},
): CurvePoint[] {
  const anchor = latestCheckpoint(d);
  if (!anchor || until < anchor.date) return [];
  const rate = opts.withoutProvision ? 0 : dailyRate(d).rate;
  const byDay = new Map<Day, number>();
  for (const f of dailyFlows(d, anchor.date, until))
    byDay.set(f.date, (byDay.get(f.date) ?? 0) + f.amount);
  for (const a of opts.additions ?? [])
    if (a.date > anchor.date && a.date <= until)
      byDay.set(a.date, (byDay.get(a.date) ?? 0) + a.amount);
  // A closed month after the anchor re-bases the curve on its frozen closing balance (§7.9).
  const frozen = new Map(d.closedMonths.map((m) => [endOfMonth(m.month), m.actual.closingBalance]));
  const n = diffDays(anchor.date, until);
  const out: CurvePoint[] = [{ date: anchor.date, balance: anchor.amount }];
  let cumulative = 0;
  let offset = 0;
  for (let k = 1; k <= n; k++) {
    const date = addDays(anchor.date, k);
    cumulative += byDay.get(date) ?? 0;
    const rawBalance = anchor.amount + cumulative - Math.round(rate * k);
    const fixed = frozen.get(date);
    if (fixed !== undefined) offset = fixed - rawBalance;
    out.push({ date, balance: rawBalance + offset });
  }
  return out;
}

/** Balance at day t: projection from the latest checkpoint <= t (re-based on a closed month when one lies between), or backward reconstruction before the first checkpoint. */
export function balanceAt(d: BudgetData, t: Day): number {
  const anchor = latestCheckpoint(d, t);
  if (anchor) {
    const rate = dailyRate(d).rate;
    const raw = (x: Day) =>
      anchor.amount +
      flowBetween(d, anchor.date, x).net -
      Math.round(rate * diffDays(anchor.date, x));
    const closed = d.closedMonths
      .map((m) => ({ end: endOfMonth(m.month), balance: m.actual.closingBalance }))
      .filter((m) => m.end > anchor.date && m.end <= t)
      .sort((a, b) => (a.end < b.end ? -1 : 1))
      .at(-1);
    return closed ? closed.balance + raw(t) - raw(closed.end) : raw(t);
  }
  const closedBefore = d.closedMonths.find((m) => endOfMonth(m.month) === t);
  if (closedBefore) return closedBefore.actual.closingBalance;
  const oldest = sortCheckpoints(d.checkpoints)[0];
  if (!oldest) return 0;
  return oldest.amount - flowBetween(d, t, oldest.date).net;
}

/** Curve over `months` months (from the month of the latest checkpoint, inclusive, to the end of the last month). */
export function curve(d: BudgetData, months = 12): CurvePoint[] {
  const anchor = latestCheckpoint(d);
  if (!anchor) return [];
  return project(d, endOfMonth(addMonths(monthOf(anchor.date), months - 1)));
}

export function lowPoint(c: CurvePoint[]): CurvePoint {
  if (c.length === 0) throw new RangeError('lowPoint: empty curve');
  let low = c[0]!;
  for (const p of c) if (p.balance < low.balance) low = p;
  return { date: low.date, balance: low.balance };
}

export interface RiskyMonth {
  month: Month;
  lowPoint: CurvePoint;
}

/** Months in which the projected balance falls below the threshold (0 by default, or the safety minimum). */
export function riskyMonths(c: CurvePoint[], threshold: number): RiskyMonth[] {
  const byMonth = new Map<Month, CurvePoint>();
  for (const p of c) {
    const m = monthOf(p.date);
    const low = byMonth.get(m);
    if (!low || p.balance < low.balance) byMonth.set(m, p);
  }
  return [...byMonth]
    .filter(([, p]) => p.balance < threshold)
    .map(([month, p]) => ({ month, lowPoint: { date: p.date, balance: p.balance } }));
}
