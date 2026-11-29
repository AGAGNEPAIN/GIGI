import {
  dailyRate,
  latestCheckpoint,
  lowPoint,
  periodOf,
  riskyMonths,
  type BudgetData,
  type Checkpoint,
  type CurvePoint,
  type Day,
  type Month,
  type RiskyMonth,
} from '../../../engine';
import { horizonCurve, todayViewOrHorizon } from './horizon';
import { incomeOn, type IncomeInfo } from './income';
import { staleDays } from './text';

export interface HomeView {
  /** The budget period shown in the chip (label of the period that contains today: "Novembre 2026"). */
  month: Month;
  /** Projected balance on the last day of the month. */
  endOfMonth: CurvePoint;
  /** The projected balance at the end of the month is below zero. */
  overdraft: boolean;
  /** The next income after today (named in "Découvert prévu avant le salaire du …"). */
  nextIncome?: IncomeInfo;
  /** Lowest point from today on, over the next 12 months. */
  lowPoint: CurvePoint;
  lastBalance: Checkpoint;
  /** Months below the safety minimum, from today on. */
  riskyMonths: RiskyMonth[];
  /** No untracked-spending provision can be estimated yet: every figure is an estimate. */
  estimate: boolean;
  /** Days since the last balance, only when it is older than 30 days. */
  staleBalanceDays?: number;
  /** Days since the last backup, only when it is older than 30 days (never backed up: no banner). */
  staleBackupDays?: number;
  /** The next 12 months, day by day, from today. */
  points: CurvePoint[];
  /** Index of the lowest point in `points`. */
  lowIndex: number;
}

/** Everything the home screen shows, from the data alone; undefined while there is no balance to start from. */
export function homeView(d: BudgetData, today: Day, lastBackupDay?: Day): HomeView | undefined {
  const anchor = latestCheckpoint(d);
  const tv = todayViewOrHorizon(d, today);
  if (!anchor || !tv) return undefined;
  const points = horizonCurve(d, today, 12);
  if (points.length === 0) return undefined;
  const low = lowPoint(points);
  const rate = dailyRate(d);
  return {
    month: periodOf(points[0]!.date, d.budget.periodStartDay),
    endOfMonth: tv.endOfMonth,
    overdraft: tv.endOfMonth.balance < 0,
    nextIncome: tv.nextIncome ? incomeOn(d, tv.nextIncome) : undefined,
    lowPoint: low,
    lastBalance: anchor,
    riskyMonths: riskyMonths(points, d.budget.minBalance, d.budget.periodStartDay),
    estimate:
      !rate.active && (rate.reason === 'no-checkpoint' || rate.reason === 'insufficient-history'),
    staleBalanceDays: staleDays(anchor.date, today),
    staleBackupDays: staleDays(lastBackupDay, today),
    points,
    lowIndex: points.findIndex((p) => p.date === low.date),
  };
}

/** Space-separated state tokens for `data-state`: "risk stale-balance". */
export function homeStateTokens(v: HomeView | undefined): string {
  if (!v) return 'no-balance';
  const tokens: string[] = [];
  if (v.estimate) tokens.push('first');
  if (v.overdraft) tokens.push('negative');
  if (v.riskyMonths.length > 0) tokens.push('risk');
  if (tokens.length === 0) tokens.push('normal');
  if (v.staleBalanceDays !== undefined) tokens.push('stale-balance');
  if (v.staleBackupDays !== undefined) tokens.push('stale-backup');
  return tokens.join(' ');
}
