import {
  chosenEnvelope,
  envelopeStatus,
  projectionRate,
  latestCheckpoint,
  lowPoint,
  periodOf,
  riskyMonths,
  savingsDeposits,
  type BudgetData,
  type Checkpoint,
  type CurvePoint,
  type Day,
  type EnvelopeStatus,
  type Month,
  type RiskyMonth,
} from '../../../engine';
import { horizonCurve, todayViewOrHorizon } from './horizon';
import { incomeOn, type IncomeInfo } from './income';
import { isReminderDue } from './reminder';
import { staleDays } from './text';

export interface NextSavings {
  date: Day;
  /** The usual (default) amount. */
  planned: number;
  /** What can be put aside without the balance getting too low. */
  amount: number;
}

function nextSavings(d: BudgetData, today: Day, until: Day): NextSavings | undefined {
  const coming = savingsDeposits(d, until).filter((x) => x.date > today && x.planned > 0);
  const date = coming[0]?.date;
  if (date === undefined) return undefined;
  const same = coming.filter((x) => x.date === date);
  return {
    date,
    planned: same.reduce((sum, x) => sum + x.planned, 0),
    amount: same.reduce((sum, x) => sum + x.amount, 0),
  };
}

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
  /** Where the chosen envelope of the period stands; absent without an envelope. */
  living?: EnvelopeStatus;
  /** The next adjustable deposit(s) to come, on one date; absent without adjustable savings. */
  savings?: NextSavings;
  /** No envelope is chosen yet while the provision is on: the screen invites to set one. */
  inviteEnvelope: boolean;
  /** The monthly reminder applies: the balance of this month is still to be entered. Replaces the stale-balance banner. */
  reminderDue: boolean;
  /** Days since the last balance, only when it is older than 30 days (and no monthly reminder is shown). */
  staleBalanceDays?: number;
  /** Days since the last backup, only when it is older than 30 days (never backed up: no banner). */
  staleBackupDays?: number;
  /** The next 12 months, day by day, from today. */
  points: CurvePoint[];
  /** Index of the lowest point in `points`. */
  lowIndex: number;
}

/** Everything the home screen shows, from the data alone; undefined while there is no balance to start from. */
export function homeView(
  d: BudgetData,
  today: Day,
  lastBackupDay?: Day,
  reminderDay?: number,
): HomeView | undefined {
  const anchor = latestCheckpoint(d);
  const tv = todayViewOrHorizon(d, today);
  if (!anchor || !tv) return undefined;
  const points = horizonCurve(d, today, 12);
  if (points.length === 0) return undefined;
  const low = lowPoint(points);
  const rate = projectionRate(d, today);
  const reminderDue = isReminderDue(d, reminderDay, today);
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
    living: envelopeStatus(d, today),
    savings: nextSavings(d, today, points.at(-1)!.date),
    inviteEnvelope: d.budget.provisionEnabled && chosenEnvelope(d) === undefined,
    reminderDue,
    // The reminder already asks for a balance: showing "last balance too old" as well would be redundant.
    staleBalanceDays: reminderDue ? undefined : staleDays(anchor.date, today),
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
  if (v.living && v.living.remaining < 0) tokens.push('living-over');
  if (tokens.length === 0) tokens.push('normal');
  if (v.reminderDue) tokens.push('reminder');
  if (v.staleBalanceDays !== undefined) tokens.push('stale-balance');
  if (v.staleBackupDays !== undefined) tokens.push('stale-backup');
  return tokens.join(' ');
}
