import { addDays, addMonths, diffDays, endOfMonth, monthOf, shiftMonths, type Day } from './dates';
import { chosenEnvelope } from './envelope';
import { periodOf } from './periods';
import { latestCheckpoint, rawCurve, type Addition, type CurvePoint } from './raw-curve';
import { occurrencesBetween } from './recurrence';
import { dailyRate } from './untracked';
import type { BudgetData, Item } from './types';

/**
 * Adjustable savings. A savings item has a default amount; people put aside what they can, so the projection lowers a
 * deposit (never raises it, never below 0) when paying it in full would bring the balance under the safety minimum
 * plus a small margin before the next income that follows the next deposit.
 */

/** Days of day-to-day spending kept above the minimum: the margin under which a purchase is called "tight". */
const MARGIN_DAYS = 3;
/** Shortest budget period: gives the highest daily pace of a monthly envelope. */
const SHORTEST_PERIOD = 28;
/** Longest interval between two deposits that is looked at (a yearly deposit). */
const LOOK_AHEAD_MONTHS = 13;
/** After the next deposit, the first income is looked for within this many days. */
const INCOME_DAYS = 31;

export const isAdjustableSavings = (p: Item): boolean =>
  p.type === 'savings' && p.fixedAmount !== true;

export interface SavingsDeposit {
  itemId: string;
  date: Day;
  /** The default amount. */
  planned: number;
  /** What can be put aside (0 <= amount <= planned). */
  amount: number;
}

interface Slot {
  itemId: string;
  date: Day;
  planned: number;
  /** Indexes in the base curve of the first and last day the deposit must leave above the floor. */
  from: number;
  to: number;
}

export interface SavingsPlanner {
  /** Deposits when `additions` (signed, e.g. a purchase) are added; deposits before the first addition do not change. */
  deposits(additions?: Addition[]): SavingsDeposit[];
  /** The projection to `until` with these additions and the deposits that go with them. */
  curve(additions?: Addition[]): CurvePoint[];
  /** How much less is put aside because of these additions (>= 0). */
  cut(additions: Addition[]): number;
  /** Sum of the default amounts. */
  total: number;
}

function floorOf(d: BudgetData): number {
  const envelope = chosenEnvelope(d);
  const perDay = envelope !== undefined ? envelope / SHORTEST_PERIOD : dailyRate(d).rate;
  return d.budget.minBalance + MARGIN_DAYS * Math.ceil(perDay);
}

/** `d` with these amounts on these dates, instead of the default ones. */
function withDeposits(d: BudgetData, deposits: SavingsDeposit[]): BudgetData {
  if (deposits.length === 0) return d;
  return {
    ...d,
    items: d.items.map((p) => {
      const own = deposits.filter((x) => x.itemId === p.id);
      return own.length === 0
        ? p
        : {
            ...p,
            adjustments: [
              ...(p.adjustments ?? []),
              ...own.map(({ date, amount }) => ({ date, amount })),
            ],
          };
    }),
  };
}

/**
 * Prepares the adjustable deposits after the latest balance and up to `until`; undefined when there is none to decide
 * (no adjustable savings, no balance, or every deposit already has its amount).
 */
export function savingsPlanner(d: BudgetData, until: Day): SavingsPlanner | undefined {
  const adjustable = new Map(d.items.filter(isAdjustableSavings).map((p) => [p.id, p]));
  const anchor = latestCheckpoint(d);
  if (adjustable.size === 0 || !anchor || until <= anchor.date) return undefined;
  const closed = new Set(d.closedMonths.map((m) => m.month));
  const undecided = (itemId: string, date: Day) =>
    adjustable.has(itemId) &&
    !adjustable.get(itemId)!.adjustments?.some((a) => a.date === date) &&
    // A real amount typed for the month is a decision too.
    !d.actuals.some(
      (a) => a.itemId === itemId && a.month === periodOf(date, d.budget.periodStartDay),
    ) &&
    !closed.has(periodOf(date, d.budget.periodStartDay));
  const beyond = endOfMonth(addMonths(monthOf(until), LOOK_AHEAD_MONTHS));
  const dated = occurrencesBetween(d, addDays(anchor.date, 1), beyond).flatMap((o) =>
    o.date === undefined ? [] : [{ ...o, date: o.date }],
  );
  const all = dated
    // A deposit that is only late keeps its amount: it was decided on its planned date.
    .filter((o) => o.nature === 'savings' && o.due === undefined && undecided(o.itemId, o.date))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const own = all.filter((o) => o.date <= until);
  if (own.length === 0) return undefined;
  const incomes = dated
    .filter((o) => o.nature === 'income' && o.amount > 0)
    .map((o) => o.date)
    .sort();

  const index = (day: Day) => diffDays(anchor.date, day);
  const slots: Slot[] = own.map((o) => {
    const next = all.find((x) => x.date > o.date)?.date ?? shiftMonths(o.date, 1);
    const limit = addDays(next, INCOME_DAYS);
    const income = incomes.find((x) => x >= next && x <= limit) ?? limit;
    const last = addDays(income, -1);
    return {
      itemId: o.itemId,
      date: o.date,
      planned: o.amount,
      from: index(o.date),
      to: index(last > o.date ? last : o.date),
    };
  });
  // The projection without any of the deposits to decide, far enough to see what each of them must leave.
  const none = withDeposits(
    d,
    all.map((o) => ({ itemId: o.itemId, date: o.date, planned: o.amount, amount: 0 })),
  );
  const end = Math.max(index(until), ...slots.map((s) => s.to));
  const base = rawCurve(none, addDays(anchor.date, end));
  const floor = floorOf(d);
  const unit = 10 ** d.budget.currency.exponent;

  /** Base balances with the additions. */
  const balancesWith = (additions: Addition[]): number[] => {
    const byIndex = new Map<number, number>();
    for (const a of additions) {
      const i = index(a.date);
      byIndex.set(i, (byIndex.get(i) ?? 0) + a.amount);
    }
    let cumulative = 0;
    return base.map((p, i) => p.balance + (cumulative += byIndex.get(i) ?? 0));
  };
  const decide = (balances: number[], decided?: { before: Day; amounts: number[] }): number[] => {
    let saved = 0;
    return slots.map((s, k) => {
      let amount = s.planned;
      if (decided && s.date < decided.before) amount = decided.amounts[k]!;
      else
        for (let i = s.from; i <= s.to; i++)
          amount = Math.min(amount, balances[i]! - saved - floor);
      // A lowered amount is a suggestion: whole units, rounded down so that it never eats into the margin.
      if (amount < s.planned && !(decided && s.date < decided.before))
        amount = Math.max(0, Math.floor(amount / unit) * unit);
      saved += amount;
      return amount;
    });
  };
  const usual = decide(balancesWith([]));
  const amountsFor = (additions: Addition[], balances: number[]): number[] => {
    if (additions.length === 0) return usual;
    const before = additions.reduce((m, a) => (a.date < m ? a.date : m), additions[0]!.date);
    return decide(balances, { before, amounts: usual });
  };
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  return {
    deposits: (additions = []) => {
      const amounts = amountsFor(additions, balancesWith(additions));
      return slots.map(({ itemId, date, planned }, k) => ({
        itemId,
        date,
        planned,
        amount: amounts[k]!,
      }));
    },
    curve: (additions = []) => {
      const balances = balancesWith(additions);
      const amounts = amountsFor(additions, balances);
      const out = new Map<number, number>();
      slots.forEach((s, k) => out.set(s.from, (out.get(s.from) ?? 0) + amounts[k]!));
      let saved = 0;
      return base.slice(0, index(until) + 1).map((p, i) => {
        saved += out.get(i) ?? 0;
        return { date: p.date, balance: balances[i]! - saved };
      });
    },
    cut: (additions) =>
      Math.max(0, sum(usual) - sum(amountsFor(additions, balancesWith(additions)))),
    total: sum(slots.map((s) => s.planned)),
  };
}

/** The adjustable deposits after the latest balance and up to `until`, with what can be put aside each time. */
export function savingsDeposits(d: BudgetData, until: Day): SavingsDeposit[] {
  return savingsPlanner(d, until)?.deposits() ?? [];
}

/** `d` where every adjustable deposit up to `until` has its adjusted amount (nothing left to decide). For reading only. */
export function withAdjustedSavings(d: BudgetData, until: Day): BudgetData {
  return withDeposits(d, savingsDeposits(d, until));
}

/**
 * To call before a balance dated `day` is added: the lowered deposits made up to that day are kept on their items, so
 * that the spending measured between the two balances is not mistaken for savings that were never made.
 */
export function keepAdjustedSavings(d: BudgetData, day: Day): BudgetData {
  return withDeposits(
    d,
    savingsDeposits(d, day).filter((x) => x.amount !== x.planned),
  );
}
