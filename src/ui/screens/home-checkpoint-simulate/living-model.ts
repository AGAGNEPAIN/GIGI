import {
  extraExpense,
  livingNow,
  monthsAhead,
  shortages,
  tightestMonth,
  typicalMonth,
  type BudgetData,
  type Day,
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
  /** Rounded down, 0 when nothing is left. */
  perDay: number;
  nextIncome?: IncomeInfo;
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
  const age = daysSince(now.balance.date, today);
  return {
    now,
    left,
    perDay: perDay(now.left, now.days, exponent),
    nextIncome: now.nextIncome ? incomeOn(d, now.nextIncome) : undefined,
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
