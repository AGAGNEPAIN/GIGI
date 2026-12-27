import { describe, expect, it } from 'vitest';
import type { BudgetData } from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import {
  homeStateTokens,
  homeView,
} from '../../../../src/ui/screens/home-checkpoint-simulate/home-model';
import {
  overdraftBudget,
  shortMonthBudget,
  staleBannersBudget,
} from '../../../../src/ui/screens/home-checkpoint-simulate/seeds';

const TODAY = '2026-11-28';

describe('homeView', () => {
  it('normal budget: money left, no month at risk, no banner', () => {
    const v = homeView(fictionalBudget(), TODAY)!;
    expect(v.month).toBe('2026-12');
    expect(v.living.left).toBe(259000);
    expect(v.months!.short).toBe(0);
    expect(v.staleBalanceDays).toBeUndefined();
    expect(v.staleBackupDays).toBeUndefined();
    expect(homeStateTokens(v)).toBe('normal');
  });

  it('money missing before the pay', () => {
    const v = homeView(overdraftBudget(), '2026-11-20')!;
    expect(v.living.left).toBeLessThan(0);
    expect(homeStateTokens(v)).toBe('negative');
  });

  it('a later month at risk', () => {
    expect(homeStateTokens(homeView(shortMonthBudget(), TODAY))).toBe('risk');
  });

  it('stale balance and backup: more than 30 days', () => {
    const v = homeView(staleBannersBudget(), TODAY, '2026-10-25')!;
    expect(v.staleBalanceDays).toBe(41);
    expect(v.staleBackupDays).toBe(34);
    expect(homeStateTokens(v)).toBe('normal stale-balance stale-backup');
  });

  it('30 days is not stale, 31 days is', () => {
    const d = fictionalBudget();
    expect(homeView(d, '2026-12-15', '2026-11-15')!.staleBalanceDays).toBeUndefined();
    expect(homeView(d, '2026-12-16', '2026-11-15')).toMatchObject({
      staleBalanceDays: 31,
      staleBackupDays: 31,
    });
  });

  it('never backed up: no backup banner', () => {
    expect(homeView(fictionalBudget(), '2027-03-01')!.staleBackupDays).toBeUndefined();
  });

  it('a very old balance still gives a figure, flagged as stale', () => {
    const v = homeView(fictionalBudget(), '2028-03-01')!;
    expect(v.staleBalanceDays).toBeGreaterThan(30);
    expect(v.months!.usual.left).toBe(141500);
  });

  it('no balance at all: nothing to show', () => {
    const empty: BudgetData = { ...fictionalBudget(), checkpoints: [] };
    expect(homeView(empty, TODAY)).toBeUndefined();
    expect(homeStateTokens(undefined)).toBe('no-balance');
  });

  it('no income: no later month', () => {
    expect(homeView({ ...fictionalBudget(), incomes: [] }, TODAY)!.months).toBeUndefined();
  });
});
