import {
  expectedPay,
  latestCheckpoint,
  type BudgetData,
  type Day,
  type ExpectedPay,
  type Month,
} from '../../../engine';
import { livingView, monthsView, type LivingView, type MonthsView } from './living-model';
import { isReminderDue } from './reminder';
import { staleDays } from './text';

export interface HomeView {
  /** The budget month being lived (label of the one that ends with the next pay: "Novembre 2026"). */
  month: Month;
  living: LivingView;
  /** An income without a fixed day that can arrive any day now. */
  pay?: ExpectedPay;
  /** Absent when no income is planned. */
  months?: MonthsView;
  /** The monthly reminder applies: the balance of this month is still to be entered. Replaces the stale-balance banner. */
  reminderDue: boolean;
  /** Days since the last balance, only when it is older than 30 days (and no monthly reminder is shown). */
  staleBalanceDays?: number;
  /** Days since the last backup, only when it is older than 30 days (never backed up: no banner). */
  staleBackupDays?: number;
}

/** Everything the home screen shows, from the data alone; undefined while there is no balance to start from. */
export function homeView(
  d: BudgetData,
  today: Day,
  lastBackupDay?: Day,
  reminderDay?: number,
): HomeView | undefined {
  const last = latestCheckpoint(d);
  const living = livingView(d, today);
  if (!last || !living) return undefined;
  const { now } = living;
  const pay = expectedPay(d, today);
  const reminderDue = isReminderDue(d, reminderDay, today);
  return {
    month: now.month,
    living,
    ...(pay?.open ? { pay } : {}),
    months: monthsView(d, now),
    reminderDue,
    // The reminder already asks for a balance: showing "last balance too old" as well would be redundant.
    staleBalanceDays: reminderDue ? undefined : staleDays(last.date, today),
    staleBackupDays: staleDays(lastBackupDay, today),
  };
}

/** Space-separated state tokens for `data-state`: "risk stale-balance". */
export function homeStateTokens(v: HomeView | undefined): string {
  if (!v) return 'no-balance';
  const tokens: string[] = [];
  if (v.living.left < 0) tokens.push('negative');
  if ((v.months?.short ?? 0) > 0) tokens.push('risk');
  if (tokens.length === 0) tokens.push('normal');
  if (v.pay) tokens.push(v.pay.lateDays > 0 ? 'pay-late' : 'pay-open');
  if (v.reminderDue) tokens.push('reminder');
  if (v.staleBalanceDays !== undefined) tokens.push('stale-balance');
  if (v.staleBackupDays !== undefined) tokens.push('stale-backup');
  return tokens.join(' ');
}
