import {
  diffDays,
  latestCheckpoint,
  plannedSpending,
  projectionRate,
  type BudgetData,
  type CurvePoint,
  type Day,
  type TodayView,
  type Upcoming,
} from '../../../engine';
import { todayViewOrHorizon } from './horizon';
import { incomeOn, type IncomeInfo } from './income';
import { wholeUnits } from './money-text';
import { staleDays } from './text';

export interface TodayModel {
  /**
   * The one figure shown large: everything that can still be spent until the next income without going under the safety
   * minimum, once the dated charges and the savings to come are paid. It includes the variable budgets and the
   * untracked spending of the forecast: `variable + untracked + spare`. Negative when even the charges do not fit.
   */
  left: number;
  /** Projected balance of today. */
  balance: number;
  /** Safety minimum kept aside. */
  minBalance: number;
  /** Variable budgets still to be spent until the next income (part of `left`). */
  variable: number;
  /** Untracked spending planned until the next income (part of `left`). */
  untracked: number;
  /** What the forecast leaves above the safety minimum at the lowest point; negative when the planned budgets do not fit. */
  spare: number;
  /** Days until the next income (at least 1). */
  days: number;
  /** The planned spending brings the balance under the safety minimum before the next income. */
  belowMinimum: boolean;
  /** Date of the last balance entered: the figures rest on it. */
  balanceDate: Day;
  /** Days since the last balance, only when it is older than 30 days (the forecast is then far from reality). */
  staleBalanceDays?: number;
  /** The next income: the figure runs until the day before. */
  nextIncome?: IncomeInfo;
  endOfMonth: CurvePoint;
  /** Lowest point between now and the next income. */
  lowPoint: CurvePoint;
  /** False when no provision is estimated: the figures are then less reliable. */
  provisionActive: boolean;
  upcoming: Upcoming[];
}

export function todayModel(
  d: BudgetData,
  today: Day,
  tv: TodayView | undefined = todayViewOrHorizon(d, today),
): TodayModel | undefined {
  const last = latestCheckpoint(d);
  if (!tv || !last) return undefined;
  const { variable, untracked } = plannedSpending(d, tv.current.date, tv.until);
  const spare = tv.lowPoint.balance - d.budget.minBalance;
  return {
    left: variable + untracked + spare,
    balance: tv.current.balance,
    minBalance: d.budget.minBalance,
    variable,
    untracked,
    spare,
    days: Math.max(1, diffDays(tv.current.date, tv.nextIncome ?? tv.until)),
    belowMinimum: spare < 0,
    balanceDate: last.date,
    staleBalanceDays: staleDays(last.date, today),
    nextIncome: tv.nextIncome ? incomeOn(d, tv.nextIncome) : undefined,
    endOfMonth: tv.endOfMonth,
    lowPoint: tv.lowPoint,
    provisionActive: projectionRate(d, today).active,
    upcoming: tv.upcoming,
  };
}

/** The figures shown, in whole units. */
export interface TodayParts {
  /** `left` rounded down, never under 0 (the headline). */
  headline: number;
  /** Rounded down, 0 when nothing is left. */
  perDay: number;
  balance: number;
  /** Charges and savings to come, net of the money expected back: `balance - charges - minBalance = left`. */
  charges: number;
  minBalance: number;
  left: number;
  /** `variable + untracked + spare = left`. */
  variable: number;
  untracked: number;
  spare: number;
}

/** Rounds the figures so that both sums shown in the detail add up exactly. Nothing is overstated. */
export function todayParts(
  model: Pick<
    TodayModel,
    'left' | 'balance' | 'minBalance' | 'variable' | 'untracked' | 'spare' | 'days'
  >,
  exponent = 2,
): TodayParts {
  const unit = 10 ** exponent;
  const nearest = (units: number) => Math.round(units / unit) * unit + 0;
  const left = wholeUnits(model.left, exponent);
  const headline = Math.max(0, left);
  const balance = nearest(model.balance);
  const minBalance = nearest(model.minBalance);
  // The margin keeps its sign: rounding never turns "it just fits" into a shortage.
  const spare = wholeUnits(model.spare, exponent);
  // Both are rounded down, so what is planned is never negative; the leftover unit goes to a part that exists.
  const planned = left - spare;
  const variable = model.untracked === 0 ? planned : Math.min(nearest(model.variable), planned);
  return {
    headline,
    perDay: wholeUnits(headline / model.days, exponent),
    balance,
    charges: balance - minBalance - left,
    minBalance,
    left,
    variable,
    untracked: planned - variable,
    spare,
  };
}
