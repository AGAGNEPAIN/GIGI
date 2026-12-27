import { addDays, diffDays, type Day } from './dates';
import { periodEnd } from './periods';
import { dailyRate, sortCheckpoints } from './untracked';
import { chosenEnvelope, envelopeDaily } from './envelope';
import { dailyFlows } from './recurrence';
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

/** Day-by-day curve from the latest checkpoint to `until` (§7.3 to §7.5), with every amount taken as it is stored. */
export function rawCurve(
  d: BudgetData,
  until: Day,
  opts: { withoutProvision?: boolean; additions?: Addition[] } = {},
): CurvePoint[] {
  const anchor = latestCheckpoint(d);
  if (!anchor || until < anchor.date) return [];
  const chosen = !opts.withoutProvision && chosenEnvelope(d) !== undefined;
  const rate = opts.withoutProvision || chosen ? 0 : dailyRate(d).rate;
  const byDay = new Map<Day, number>();
  for (const f of dailyFlows(d, anchor.date, until))
    byDay.set(f.date, (byDay.get(f.date) ?? 0) + f.amount);
  if (chosen)
    for (const e of envelopeDaily(d, anchor.date, until))
      byDay.set(e.date, (byDay.get(e.date) ?? 0) - e.amount);
  for (const a of opts.additions ?? [])
    if (a.date > anchor.date && a.date <= until)
      byDay.set(a.date, (byDay.get(a.date) ?? 0) + a.amount);
  // A closed month after the anchor re-bases the curve on its frozen closing balance (§7.9).
  const p = d.budget.periodStartDay;
  const frozen = new Map(
    d.closedMonths.map((m) => [periodEnd(m.month, p), m.actual.closingBalance]),
  );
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
