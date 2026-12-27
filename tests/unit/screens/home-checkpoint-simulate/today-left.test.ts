import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import {
  occurrencesBetween,
  plannedSpending,
  project,
  type BudgetData,
} from '../../../../src/engine';
import { overdraftBudget } from '../../../../src/ui/screens/home-checkpoint-simulate/seeds';
import {
  todayModel,
  todayParts,
} from '../../../../src/ui/screens/home-checkpoint-simulate/today-model';
import { cents, cp, empty, income, item } from '../../engine/fixtures';

/** 2 000 € on 27 Dec, month starting on the 29th, salary on 29 Jan. */
function simple(minBalance = 0, untrackedMonthly = cents(620)): BudgetData {
  const d = empty({
    incomes: [income('salary', cents(2900), 29, { start: '2027-01-01' })],
    items: [
      item('rent', 'Rent', 'recurring', cents(700), { dayOfMonth: 5, start: '2027-01-01' }),
      item('save', 'Savings', 'savings', cents(100), { dayOfMonth: 10, start: '2027-01-01' }),
      item('food', 'Food', 'variable', cents(310), { start: '2027-01-01' }),
    ],
    checkpoints: [cp('c1', '2026-12-28', cents(2000))],
  });
  return {
    ...d,
    budget: {
      ...d.budget,
      periodStartDay: 29,
      minBalance,
      provisionEnabled: true,
      untrackedMonthly,
    },
  };
}

describe('what is left to spend until the next income', () => {
  it('is the balance less the charges and the savings to come', () => {
    const m = todayModel(simple(), '2026-12-28')!;
    expect(m.nextIncome?.date).toBe('2027-01-29');
    expect(m.left).toBe(cents(2000 - 700 - 100));
    expect(m).toMatchObject({
      balance: cents(2000),
      variable: cents(310),
      untracked: cents(620),
      spare: cents(270),
      days: 32,
      belowMinimum: false,
      balanceDate: '2026-12-28',
    });
    expect(todayParts(m)).toEqual({
      headline: cents(1200),
      perDay: cents(37),
      balance: cents(2000),
      charges: cents(800),
      minBalance: 0,
      left: cents(1200),
      variable: cents(310),
      untracked: cents(620),
      spare: cents(270),
    });
  });

  it('keeps the safety minimum aside', () => {
    const m = todayModel(simple(cents(150)), '2026-12-28')!;
    expect(m.left).toBe(cents(1050));
    expect(m.spare).toBe(cents(120));
  });

  it('says when the planned budgets do not fit (the savings are then given up first)', () => {
    const m = todayModel(simple(0, cents(1240)), '2026-12-28')!;
    expect(m.left).toBe(cents(2000 - 700));
    expect(m.spare).toBe(cents(1300 - 310 - 1240));
    expect(m.belowMinimum).toBe(true);
    expect(todayParts(m).headline).toBe(cents(1300));
  });

  it('never announces a negative amount', () => {
    const m = todayModel(simple(cents(5000)), '2026-12-28')!;
    expect(m.left).toBe(cents(2000 - 700 - 5000));
    expect(todayParts(m)).toMatchObject({ headline: 0, perDay: 0, left: cents(-3700) });
  });

  it('agrees with the curve, with a chosen envelope or a measured rate', () => {
    for (const d of [simple(), fictionalBudget(), overdraftBudget()]) {
      const today = d.checkpoints.at(-1)!.date;
      const m = todayModel(d, today)!;
      const until = project(d, '2027-12-31').filter((p) => p.date < m.nextIncome!.date);
      const planned = plannedSpending(d, today, until.at(-1)!.date);
      const dated = occurrencesBetween(d, today, until.at(-1)!.date)
        .filter((o) => o.date !== undefined && o.date > today)
        .reduce((n, o) => n + (o.nature === 'reimbursement' ? -o.amount : o.amount), 0);
      expect(until.at(-1)!.balance).toBe(m.balance - dated - planned.variable - planned.untracked);
    }
  });

  it('the figures shown add up, and never overstate what is left', () => {
    const amount = fc.integer({ min: 0, max: 500_000 });
    fc.assert(
      fc.property(
        fc.integer({ min: -100_000, max: 900_000 }),
        amount,
        amount,
        fc.oneof(fc.constant(0), amount),
        fc.integer({ min: -300_000, max: 300_000 }),
        fc.integer({ min: 1, max: 40 }),
        (balance, minBalance, variable, untracked, spare, days) => {
          const left = variable + untracked + spare;
          const p = todayParts({ left, balance, minBalance, variable, untracked, spare, days });
          expect(p.balance - p.charges - p.minBalance).toBe(p.left);
          expect(p.variable + p.untracked + p.spare).toBe(p.left);
          expect(p.left).toBeLessThanOrEqual(left);
          expect(p.variable).toBeGreaterThanOrEqual(0);
          expect(p.untracked).toBeGreaterThanOrEqual(0);
          if (untracked === 0) expect(p.untracked).toBe(0);
          expect(p.perDay * days).toBeLessThanOrEqual(Math.max(0, left));
          expect(Math.abs(p.untracked - untracked)).toBeLessThanOrEqual(200);
        },
      ),
    );
  });
});
