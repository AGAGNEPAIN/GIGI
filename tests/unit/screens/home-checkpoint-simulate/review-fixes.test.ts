import { describe, expect, it } from 'vitest';
import { latestCheckpoint, type BudgetData } from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import {
  applyCheckpoint,
  assessEntry,
  cleanEntry,
  recentGap,
  sameDayConflict,
  savedModel,
} from '../../../../src/ui/screens/home-checkpoint-simulate/checkpoint-model';
import {
  homeStateTokens,
  homeView,
} from '../../../../src/ui/screens/home-checkpoint-simulate/home-model';
import { queryKey } from '../../../../src/ui/screens/home-checkpoint-simulate/query';
import {
  simulateOutcome,
  simulateView,
} from '../../../../src/ui/screens/home-checkpoint-simulate/simulate-model';
import { overdraftBudget } from '../../../../src/ui/screens/home-checkpoint-simulate/seeds';
import {
  todayModel,
  todayParts,
} from '../../../../src/ui/screens/home-checkpoint-simulate/today-model';

describe('today ceiling below the safety minimum', () => {
  it('is 0 (not the untracked rate) when the low point is under the minimum', () => {
    const base = overdraftBudget(); // 100 € on 15 Nov, 33 € a day
    const d: BudgetData = { ...base, budget: { ...base.budget, minBalance: 50000 } };
    const m = todayModel(d, '2026-11-20')!;
    expect(m.lowPoint.balance).toBeLessThan(50000);
    expect(m.untrackedPerDay).toBe(3300);
    expect(m.roomPerDay).toBe(0);
    expect(m.belowMinimum).toBe(true);
    expect(m.ceilingPerDay).toBe(0);
    expect(todayParts(m)).toEqual({ ceiling: 0, rate: 0, room: 0 });
  });
  it('keeps the sum of rate and room when the minimum is respected', () => {
    const m = todayModel(fictionalBudget(), '2026-11-28')!;
    expect(m.belowMinimum).toBe(false);
    const p = todayParts(m);
    expect(p.rate + p.room).toBe(p.ceiling);
    expect(p.ceiling).toBeLessThanOrEqual(m.ceilingPerDay);
    expect(p.ceiling).toBeGreaterThan(0);
  });
});

describe('a last balance more than 13 months old', () => {
  const d = fictionalBudget();
  const today = '2028-03-01';
  it('still gives the home and today figures, flagged as stale', () => {
    const v = homeView(d, today)!;
    expect(v).toBeDefined();
    expect(v.staleBalanceDays).toBeGreaterThan(30);
    expect(v.points[0]!.date).toBe(today);
    expect(homeStateTokens(v)).toContain('stale-balance');
    const m = todayModel(d, today)!;
    expect(m).toBeDefined();
    expect(m.staleBalanceDays).toBe(v.staleBalanceDays);
    expect(m.endOfMonth.date).toBe('2028-03-31');
  });
  it('is only "no balance" without any checkpoint', () => {
    expect(homeView({ ...d, checkpoints: [] }, today)).toBeUndefined();
    expect(todayModel({ ...d, checkpoints: [] }, today)).toBeUndefined();
  });
});

describe('simulation range and effective date', () => {
  const d = fictionalBudget();
  const once = (amount: number, date: string) => ({ amount, date, mode: 'once' as const });
  it('a purchase after the end of the curve is out of range, never a false "yes"', () => {
    const o = simulateOutcome(d, once(30000, '2028-01-15'));
    expect(o.kind).toBe('out-of-range');
    if (o.kind === 'out-of-range') expect(o.lastDay).toBe('2027-10-31');
    expect(simulateView(d, once(30000, '2028-01-15'))).toBeUndefined();
  });
  it('the last day of the curve is still in range', () => {
    expect(simulateOutcome(d, once(30000, '2027-10-31')).kind).toBe('ready');
  });
  it('spread installments running past the curve are out of range', () => {
    const o = simulateOutcome(d, {
      amount: 30000,
      date: '2027-09-15',
      mode: 'spread',
      installments: 6,
    });
    expect(o.kind).toBe('out-of-range');
  });
  it('a stale balance gives a shorter window: a purchase today is out of range', () => {
    const old: BudgetData = {
      ...d,
      checkpoints: [{ id: 'old', date: '2026-01-10', amount: 100000 }],
    };
    expect(simulateOutcome(old, once(1000, '2027-03-01')).kind).toBe('out-of-range');
  });
  it('a date on or before the last balance is moved to the next day and says so', () => {
    const o = simulateOutcome(d, once(30000, '2026-11-10'));
    expect(o.kind).toBe('ready');
    if (o.kind === 'ready') {
      expect(o.view.moved).toBe(true);
      expect(o.view.effectiveDate).toBe('2026-11-16');
    }
    const n = simulateOutcome(d, once(30000, '2026-11-20'));
    expect(n.kind).toBe('ready');
    if (n.kind === 'ready') expect(n.view.moved).toBe(false);
  });
  it('without amount or balance it is empty', () => {
    expect(simulateOutcome(d, { amount: undefined, date: '2026-11-20', mode: 'once' }).kind).toBe(
      'empty',
    );
    expect(simulateOutcome({ ...d, checkpoints: [] }, once(100, '2026-11-20')).kind).toBe('empty');
  });
});

describe('verdict from the purchase date on', () => {
  const d = overdraftBudget(); // the forecast dips below zero before the salary of 1 Dec
  it('a dip before the purchase neither flips the verdict nor moves the low point', () => {
    const during = simulateView(d, { amount: 1000, date: '2026-11-20', mode: 'once' })!;
    expect(during.verdict).toBe('no'); // the purchase itself is in the dip
    const after = simulateView(d, { amount: 1000, date: '2026-12-05', mode: 'once' })!;
    expect(after.verdict).not.toBe('no');
    expect(after.low.date >= '2026-12-05').toBe(true);
    expect(after.lowWithout.date >= '2026-12-05').toBe(true);
    expect(after.withPurchase[0]!.date).toBe('2026-12-05');
    expect(after.withPurchase.some((p) => p.date === after.low.date)).toBe(true);
  });
  it('suggests a date after the pre-existing dip for a "no"', () => {
    const v = simulateView(d, { amount: 1000, date: '2026-11-20', mode: 'once' })!;
    expect(v.suggestedDate).toBeDefined();
    expect(v.suggestedDate! > '2026-11-30').toBe(true);
  });
});

describe('cleanEntry separators', () => {
  it.each([
    ['1.184,50', '1184,50'],
    ['1,184.50', '1184,50'],
    ['2.000', '2000'],
    ['2,000', '2000'],
    ['1.234.567', '1234567'],
    ['12.5', '12,5'],
    ['12,', '12,'],
    ['1.184,', '1184,'],
    ['1 184,50 €', '1184,50'],
    ['-1.184,50', '-1184,50'],
    ['0.125', '0,12'],
    ['1184.50', '1184,50'],
  ])('%s becomes %s', (input, expected) => {
    expect(cleanEntry(input)).toBe(expected);
  });
});

describe('checks use the last KEPT checkpoint', () => {
  // A on 1 Jan; B on 4 Jan is merged (3 days); a new balance on 9 Jan is 8 days after A (not "recent")
  // even though it is 5 days after B.
  const base = fictionalBudget();
  const d: BudgetData = {
    ...base,
    checkpoints: [
      { id: 'a', date: '2026-01-01', amount: 100000 },
      { id: 'b', date: '2026-01-04', amount: 99000 },
    ],
  };
  it('is not "recent" when the last kept balance is 7 days or more earlier', () => {
    expect(recentGap(d, '2026-01-09')).toBeUndefined();
    expect(assessEntry(d, '2026-01-09', 90000).state).not.toBe('recent');
  });
  it('is "recent" when it is within 7 days of the last kept balance', () => {
    expect(recentGap(d, '2026-01-06')).toBe(5);
  });
  it('the saved screen says "recent" only for a balance the engine merged', () => {
    expect(savedModel(d, 'b')!.feedback).toEqual({ kind: 'recent' });
    expect(savedModel(d, 'a')!.feedback.kind).not.toBe('recent');
    const withC = applyCheckpoint(d, { date: '2026-01-09', amount: 98000 });
    expect(savedModel(withC.data, withC.id)!.feedback.kind).not.toBe('recent');
  });
  it('detects another balance on the same day, except the one being edited', () => {
    expect(sameDayConflict(d, '2026-01-04')).toBe(true);
    expect(sameDayConflict(d, '2026-01-04', 'b')).toBe(false);
    expect(sameDayConflict(d, '2026-01-05')).toBe(false);
    expect(latestCheckpoint(d)!.id).toBe('b');
  });
});

describe('queryKey', () => {
  it('ignores the order of parameters and changes with the values', () => {
    expect(queryKey({ b: '2', a: '1' })).toBe(queryKey({ a: '1', b: '2' }));
    expect(queryKey({ a: '1' })).not.toBe(queryKey({ a: '2' }));
    expect(queryKey({})).toBe('');
  });
});
