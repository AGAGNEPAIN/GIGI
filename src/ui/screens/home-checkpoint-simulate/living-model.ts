import {
  addMonths,
  clampedDay,
  diffDays,
  expectedPay,
  extraExpense,
  livingNow,
  monthOf,
  monthsAhead,
  operationsWithoutPay,
  shortages,
  tightestMonth,
  typicalMonth,
  type BudgetData,
  type Day,
  type ExpectedPay,
  type LivingNow,
  type MonthLiving,
  type Month,
  type Operation,
} from '../../../engine';
import { incomeOn, type IncomeInfo } from './income';
import { wholeUnits } from './money-text';
import { daysSince } from './text';

/** From this many days, the spending made since the last balance makes the figure too high to go unsaid. */
export const OLD_BALANCE_DAYS = 7;

/** "Il vous reste": the headline of the app and the rows that explain it, in whole currency units. */
export interface LivingView {
  now: LivingNow;
  /** Rounded down; negative when money is missing. */
  left: number;
  /** Rounded down, 0 when nothing is left or when nobody knows for how many days. */
  perDay: number;
  nextIncome?: IncomeInfo;
  /** Share (0 to 1) of the pay month still to live; absent without a next pay. */
  remaining?: number;
  /** `balance + income - charges - savings - minBalance = left`, once rounded. */
  rows: { balance: number; income: number; charges: number; savings: number; minBalance: number };
  /** Days since the balance the figure starts from, only when it is not recent. */
  oldBalanceDays?: number;
}

export function livingView(d: BudgetData, today: Day): LivingView | undefined {
  const now = livingNow(d, today);
  if (!now) return undefined;
  const { exponent } = d.budget.currency;
  const nearest = (units: number) => Math.round(units / 10 ** exponent) * 10 ** exponent + 0;
  const left = wholeUnits(now.left, exponent);
  const balance = nearest(now.balance.amount);
  const income = nearest(now.income);
  const savings = nearest(now.savings);
  const minBalance = nearest(d.budget.minBalance);
  const next = now.nextIncome;
  const age = daysSince(now.balance.date, today);
  return {
    now,
    left,
    perDay: now.late ? 0 : perDay(now.left, now.days, exponent),
    ...(next
      ? {
          nextIncome: incomeOn(d, next, today),
          ...(now.late ? {} : { remaining: remainingShare(now, next) }),
        }
      : {}),
    // The charges take the rounding, so that the rows add up to the headline.
    rows: {
      balance,
      income,
      charges: balance + income - savings - minBalance - left,
      savings,
      minBalance,
    },
    ...(age >= OLD_BALANCE_DAYS ? { oldBalanceDays: age } : {}),
  };
}

/** Days left out of the days between two pays; 1 when the next pay is more than a month away. */
function remainingShare(now: LivingNow, next: Day): number {
  const previous = clampedDay(addMonths(monthOf(next), -1), now.payDay);
  return Math.min(1, now.days / diffDays(previous, next));
}

/** How many operations the home screen lists; one more is shown rather than announced as "1 autre". */
const UPCOMING_ROWS = 3;

/** "À venir": the next operations before the pay, then how many follow and what they add up to. */
export interface Upcoming {
  next: Operation[];
  others: { count: number; total: number };
  /** The next pay, when it has no fixed day and the list stops at it. */
  pay?: ExpectedPay;
}

/** How far the list goes while a late pay is waited for: nobody knows how long that lasts. */
const DAYS_WITHOUT_PAY = 14;

export function upcoming(d: BudgetData, now: LivingNow): Upcoming {
  const all = now.late
    ? operationsWithoutPay(d, now, DAYS_WITHOUT_PAY)
    : [...now.operations, ...now.later].filter((o) => o.date >= now.from && !o.arrived);
  const pay = now.late ? undefined : expectedPay(d, now.today);
  const shown = all.length <= UPCOMING_ROWS + 1 ? all.length : UPCOMING_ROWS;
  const rest = all.slice(shown);
  return {
    next: all.slice(0, shown),
    ...(pay && pay.due === now.nextDue ? { pay } : {}),
    others: { count: rest.length, total: rest.reduce((sum, o) => sum + o.amount, 0) },
  };
}

/** What `left` gives per day, rounded down; 0 when nothing is left. */
export const perDay = (left: number, days: number, exponent = 2): number =>
  Math.max(0, wholeUnits(left / days, exponent));

/** "Les mois suivants": a month like the others, and the one that leaves the least when it differs. */
export interface MonthsView {
  usual: MonthLiving;
  tight?: MonthLiving;
  /** The expense that makes that month tighter. */
  reason?: Operation;
  /** How many of these months do not cover their charges and savings. */
  short: number;
}

export function monthsView(d: BudgetData, now: LivingNow): MonthsView | undefined {
  const months = monthsAhead(d, now);
  const usual = typicalMonth(months);
  const tight = tightestMonth(months);
  if (!usual || !tight) return undefined;
  const { exponent } = d.budget.currency;
  const short = shortages(now, months).filter((s) => s.month !== undefined).length;
  if (wholeUnits(tight.left, exponent) === wholeUnits(usual.left, exponent))
    return { usual, short };
  return { usual, tight, reason: extraExpense(tight, usual), short };
}

/** The detail of one of the months after the next pay; undefined for any other month. */
export function monthDetail(d: BudgetData, today: Day, month: Month): MonthLiving | undefined {
  const now = livingNow(d, today);
  return now && monthsAhead(d, now).find((m) => m.month === month);
}
