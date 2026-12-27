import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../src/demo/fiction';
import {
  addDays,
  assessBalance,
  awaitedOperations,
  balanceAt,
  measures,
  monthSummary,
  occurrencesBetween,
  project,
  todayView,
  validateBudgetData,
  type BudgetData,
  type Checkpoint,
  type Item,
} from '../../../src/engine';

const RENT = { itemId: 'rent', date: '2026-12-05' };
const cp = (id: string, date: string, amount: number, pending?: Checkpoint['pending']) => ({
  id,
  date,
  amount,
  ...(pending ? { pending } : {}),
});
const withCheckpoints = (...cps: Checkpoint[]): BudgetData => ({
  ...fictionalBudget(),
  checkpoints: [...fictionalBudget().checkpoints, ...cps],
});
const rentDates = (d: BudgetData) =>
  occurrencesBetween(d, '2026-12-01', '2026-12-31')
    .filter((o) => o.itemId === 'rent')
    .map((o) => o.date);

describe('awaitedOperations', () => {
  const ids = (d: BudgetData, day: string, editing?: string) =>
    awaitedOperations(d, day, editing).map((a) => a.itemId);

  it('lists what was planned on the day of the balance and the 3 days before', () => {
    const d = fictionalBudget();
    expect(ids(d, '2026-12-04')).toEqual([]);
    expect(ids(d, '2026-12-05')).toEqual(['rent']);
    expect(ids(d, '2026-12-08')).toEqual(['rent']);
    expect(ids(d, '2026-12-09')).toEqual([]);
    expect(ids(d, '2026-12-12')).toEqual(['power', 'internet']);
    expect(awaitedOperations(d, '2026-11-28')).toEqual([
      { itemId: 'salary', label: 'Salaire', date: '2026-11-28', amount: 240000, nature: 'income' },
    ]);
  });

  it('does not ask again about what an earlier balance already included', () => {
    expect(ids(withCheckpoints(cp('c', '2026-12-05', 100000)), '2026-12-06')).toEqual([]);
  });

  it('asks again about what was missing, however late it is, until it went through', () => {
    const late = withCheckpoints(cp('c', '2026-12-06', 100000, [RENT]));
    expect(ids(late, '2026-12-25')).toEqual(['rent']);
    const done = { ...late, checkpoints: [...late.checkpoints, cp('e', '2026-12-25', 1000)] };
    expect(ids(done, '2026-12-26')).toEqual([]);
  });

  it('ignores the balance being edited, and expected reimbursements', () => {
    const d = withCheckpoints(cp('c', '2026-12-05', 100000));
    const items = d.items.map((i): Item =>
      i.id === 'rent' ? { ...i, sharing: { person: 'Sam', rateBp: 5000, start: '2026-01-01' } } : i,
    );
    expect(ids({ ...d, items }, '2026-12-05', 'c')).toEqual(['rent']);
  });
});

describe('an operation missing from a balance', () => {
  const late = withCheckpoints(cp('c', '2026-12-06', 150000, [RENT]));
  const done = withCheckpoints(cp('c', '2026-12-06', 150000));

  it('applies the day after the balance', () => {
    expect(rentDates(late)).toEqual(['2026-12-07']);
    expect(project(late, '2026-12-06').at(-1)!.balance).toBe(150000);
    const gap = (day: string) =>
      project(done, day).at(-1)!.balance - project(late, day).at(-1)!.balance;
    // The rent, plus the pace of spending measured without it.
    expect(gap('2026-12-07')).toBeGreaterThan(80000);
    expect(todayView(late, '2026-12-06')!.upcoming[0]).toMatchObject({
      itemId: 'rent',
      date: '2026-12-07',
      amount: -80000,
    });
  });

  it('is not mistaken for spending: the measure is the same as if both had happened', () => {
    const paid = withCheckpoints(cp('c', '2026-12-06', 70000));
    expect(measures(late).at(-1)!.untracked).toBe(measures(paid).at(-1)!.untracked);
  });

  it('moves on while the next balances miss it too, and stops at the first one that has it', () => {
    const d = (...rest: Checkpoint[]) => ({ ...late, checkpoints: [...late.checkpoints, ...rest] });
    expect(rentDates(d(cp('e', '2026-12-08', 140000, [RENT])))).toEqual(['2026-12-09']);
    expect(
      rentDates(d(cp('e', '2026-12-08', 60000), cp('f', '2026-12-10', 50000, [RENT]))),
    ).toEqual(['2026-12-07']);
  });

  it('is ignored when the item is gone or its date changed', () => {
    const items = late.items.filter((i) => i.id !== 'rent');
    expect(rentDates({ ...late, items })).toEqual([]);
    const moved = late.items.map((i) => (i.id === 'rent' ? { ...i, dayOfMonth: 3 } : i));
    expect(rentDates({ ...late, items: moved })).toEqual(['2026-12-03']);
  });

  it('works for a salary', () => {
    const d = withCheckpoints(
      cp('c', '2026-11-28', 50000, [{ itemId: 'salary', date: '2026-11-28' }]),
    );
    expect(todayView(d, '2026-11-28')!.nextIncome).toBe('2026-11-29');
  });

  it('is expected neither in the balance being entered', () => {
    const d = fictionalBudget();
    const plain = assessBalance(d, '2026-12-06', 100000).expected!;
    expect(assessBalance(d, '2026-12-06', 100000, 0, [RENT]).expected).toBe(plain + 80000);
  });

  it('a late adjustable deposit keeps its amount', () => {
    const d = fictionalBudget();
    const savings: Item = {
      ...d.items[0]!,
      id: 'save',
      label: 'Épargne',
      type: 'savings',
      dayOfMonth: 5,
      versions: [{ effectiveFrom: '2026-01-01', amount: 30000 }],
    };
    const data: BudgetData = {
      ...d,
      items: [...d.items, savings],
      checkpoints: [
        ...d.checkpoints,
        cp('c', '2026-12-06', 200000, [{ itemId: 'save', date: '2026-12-05' }]),
      ],
    };
    expect(todayView(data, '2026-12-06')!.upcoming[0]).toMatchObject({
      itemId: 'save',
      date: '2026-12-07',
      amount: -30000,
    });
  });

  it('keeps the table coherent when it slips into the next budget month', () => {
    const base = fictionalBudget();
    const items = base.items.map((i) => (i.id === 'rent' ? { ...i, dayOfMonth: 31 } : i));
    const d: BudgetData = {
      ...base,
      items,
      checkpoints: [
        ...base.checkpoints,
        cp('c', '2026-12-31', 200000, [{ itemId: 'rent', date: '2026-12-31' }]),
      ],
    };
    const december = monthSummary(d, '2026-12').actual;
    const january = monthSummary(d, '2027-01').actual;
    expect(december.closingBalance).toBe(200000);
    expect(january.opening).toBe(200000);
    expect(january.fixedCharges - december.fixedCharges).toBe(2 * 80000);
  });

  it('property: nothing is lost, the curve always joins the one where it was paid on time', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 1, max: 60 }), (wait, n) => {
        const base = fictionalBudget();
        // No provision: only the dated operations are compared.
        const day = addDays('2026-12-05', wait);
        const make = (amount: number, pending?: Checkpoint['pending']): BudgetData => ({
          ...base,
          budget: { ...base.budget, provisionEnabled: false },
          checkpoints: [cp('c', day, amount, pending)],
        });
        const t = addDays(day, n);
        expect(balanceAt(make(180000, [RENT]), t)).toBe(balanceAt(make(100000), t));
      }),
    );
  });
});

describe('validation', () => {
  it('accepts the missing operations and refuses a wrong shape', () => {
    expect(validateBudgetData(withCheckpoints(cp('c', '2026-12-06', 1, [RENT])))).toEqual([]);
    const bad = withCheckpoints(cp('c', '2026-12-06', 1, [{ itemId: 'rent', date: 'x' }]));
    expect(validateBudgetData(bad)).toEqual([
      'checkpoints[2].pending: [{ itemId, date }] expected',
    ]);
  });
});
