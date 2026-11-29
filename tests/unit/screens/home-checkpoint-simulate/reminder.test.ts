import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import type { BudgetData } from '../../../../src/engine';
import { isReminderDue } from '../../../../src/ui/screens/home-checkpoint-simulate/reminder';
import {
  homeStateTokens,
  homeView,
} from '../../../../src/ui/screens/home-checkpoint-simulate/home-model';

function withCheckpoints(dates: string[]): BudgetData {
  const d = fictionalBudget();
  return { ...d, checkpoints: dates.map((date, i) => ({ id: `c${i}`, date, amount: 100000 })) };
}

describe('isReminderDue', () => {
  const d = withCheckpoints(['2026-10-31']);

  it('is not due the day before the reminder day, and is due on it and after', () => {
    expect(isReminderDue(d, 10, '2026-11-09')).toBe(false);
    expect(isReminderDue(d, 10, '2026-11-10')).toBe(true);
    expect(isReminderDue(d, 10, '2026-11-30')).toBe(true);
  });

  it('clamps the reminder day to the month length (31 in February is the 28th)', () => {
    expect(isReminderDue(d, 31, '2027-02-27')).toBe(false);
    expect(isReminderDue(d, 31, '2027-02-28')).toBe(true);
    expect(isReminderDue(d, 31, '2028-02-28')).toBe(false); // leap year: the 29th
    expect(isReminderDue(d, 31, '2028-02-29')).toBe(true);
    expect(isReminderDue(d, 31, '2026-11-29')).toBe(false); // 30-day month: the 30th
    expect(isReminderDue(d, 31, '2026-11-30')).toBe(true);
  });

  it('is not cleared by a balance dated before the reminder day', () => {
    const early = withCheckpoints(['2026-11-05']);
    expect(isReminderDue(early, 10, '2026-11-12')).toBe(true);
    expect(isReminderDue(early, 5, '2026-11-12')).toBe(false);
  });

  it('is cleared by a balance dated on the reminder day or later in the month', () => {
    expect(isReminderDue(withCheckpoints(['2026-11-10']), 10, '2026-11-12')).toBe(false);
    expect(isReminderDue(withCheckpoints(['2026-11-12']), 10, '2026-11-12')).toBe(false);
  });

  it('a balance of another month does not clear it, so it comes back next month', () => {
    const cleared = withCheckpoints(['2026-11-10']);
    expect(isReminderDue(cleared, 10, '2026-11-20')).toBe(false);
    expect(isReminderDue(cleared, 10, '2026-12-10')).toBe(true);
    expect(isReminderDue(cleared, 10, '2026-12-09')).toBe(false);
  });

  it('is off without a reminder day, and without a budget or a balance', () => {
    expect(isReminderDue(d, undefined, '2026-11-30')).toBe(false);
    expect(isReminderDue(undefined, 10, '2026-11-30')).toBe(false);
    expect(isReminderDue(withCheckpoints([]), 10, '2026-11-30')).toBe(false);
  });
});

describe('homeView and the reminder', () => {
  const d = fictionalBudget(); // last balance 15 Nov
  it('shows the reminder instead of the stale-balance banner, and keeps the backup banner', () => {
    const v = homeView(d, '2026-12-26', '2026-10-26', 20)!;
    expect(v.reminderDue).toBe(true);
    expect(v.staleBalanceDays).toBeUndefined();
    expect(v.staleBackupDays).toBe(61);
    expect(homeStateTokens(v)).toBe('normal reminder stale-backup');
  });
  it('without a reminder day the stale-balance banner is unchanged', () => {
    const v = homeView(d, '2026-12-26', undefined, undefined)!;
    expect(v.reminderDue).toBe(false);
    expect(v.staleBalanceDays).toBe(41);
  });
  it('before the reminder day nothing is shown for a recent balance', () => {
    const v = homeView(d, '2026-11-28', undefined, 29)!;
    expect(v.reminderDue).toBe(false);
    expect(homeStateTokens(v)).toBe('normal');
  });
  it('no banner state without a balance', () => {
    expect(homeView({ ...d, checkpoints: [] }, '2026-11-28', undefined, 1)).toBeUndefined();
  });
});
