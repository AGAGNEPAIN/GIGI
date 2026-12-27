import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  assessBalance,
  closeMonth,
  flowBetween,
  monthSummary,
  monthlyTable,
  Money,
  occurrencesBetween,
  type BudgetData,
} from '../../../src/engine';
import { cp, datasetA, empty, item } from './fixtures';

describe('properties', () => {
  it('spreading: the installments always add up to the total', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5_000_000 }),
        fc.integer({ min: 1, max: 36 }),
        (total, n) => {
          const d = empty({
            items: [
              item('t', 'T', 'recurring', total, {
                dayOfMonth: 10,
                start: '2026-01-10',
                spread: { installments: n },
              }),
            ],
          });
          const o = occurrencesBetween(d, '2026-01-01', '2030-12-31').filter(
            (x) => x.itemId === 't',
          );
          expect(o).toHaveLength(n);
          expect(o.reduce((s, x) => s + x.amount, 0)).toBe(total);
        },
      ),
    );
  });
  it('sharing: my share + the other share = the total, for any rate', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 9_999_999 }),
        fc.integer({ min: 1, max: 9999 }),
        (amount, rateBp) => {
          const d = empty({
            items: [
              item('p', 'P', 'one-off', amount, {
                start: '2026-05-05',
                sharing: { person: 'X', rateBp, start: '2026-01-01' },
              }),
            ],
          });
          const o = occurrencesBetween(d, '2026-05-01', '2026-05-31');
          const reimbursement = o.find((x) => x.nature === 'reimbursement')?.amount ?? 0;
          const [mine, theirs] = Money.fromMinorUnits(amount)
            .allocate([10000 - rateBp, rateBp])
            .map((x) => x.minorUnits);
          expect(reimbursement).toBe(theirs);
          expect(mine! + theirs!).toBe(amount);
        },
      ),
    );
  });
  it('savings are never an expense nor day-to-day spending', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 500_000 }),
        fc.integer({ min: 16, max: 30 }),
        (amount, day) => {
          const base = datasetA();
          const withSavings: BudgetData = {
            ...base,
            items: [
              ...base.items,
              item('save', 'Savings account', 'savings', amount, {
                dayOfMonth: day,
                start: '2026-10-01',
              }),
            ],
          };
          // Same real balance as before, minus the transfer: the measured gap must not change.
          const [p1, p2] = base.checkpoints as [ReturnType<typeof cp>, ReturnType<typeof cp>];
          withSavings.checkpoints = [p1, { ...p2, amount: p2.amount - amount }];
          const f = flowBetween(withSavings, '2026-10-15', '2026-11-15');
          const f0 = flowBetween(base, '2026-10-15', '2026-11-15');
          expect(f.expenses).toBe(f0.expenses);
          expect(f.savings).toBe(amount);
          const spent = (d: BudgetData) => monthSummary(d, '2026-10').actual.untracked;
          expect(spent(withSavings)).toBe(spent(base));
        },
      ),
      { numRuns: 50 },
    );
  });
  it('a closed month is immutable; deleting a checkpoint does not change it', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 400_000 }), { minLength: 1, maxLength: 4 }),
        fc.nat(),
        (balances, idx) => {
          const base = datasetA();
          const extra = balances.map((s, i) =>
            cp(`x${i}`, `2026-1${i > 1 ? 2 : 1}-${String(20 + i).padStart(2, '0')}`, s),
          );
          const d0 = { ...base, checkpoints: [...base.checkpoints, ...extra] };
          const d1 = closeMonth(d0, '2026-10');
          const frozen = monthSummary(d1, '2026-10');
          const removed = d1.checkpoints[idx % d1.checkpoints.length]!;
          const d2 = { ...d1, checkpoints: d1.checkpoints.filter((p) => p.id !== removed.id) };
          expect(monthSummary(d2, '2026-10')).toEqual(frozen);
          expect(monthlyTable(d2, '2026-10', 1).months[0]!.summary).toEqual(frozen.actual);
        },
      ),
      { numRuns: 40 },
    );
  });
  it('the guard rail never reports "unusual" without history', () => {
    fc.assert(
      fc.property(fc.integer({ min: -1_000_000, max: 1_000_000 }), (balance) => {
        const d = empty({ checkpoints: [cp('a', '2026-01-01', 100000)] });
        expect(assessBalance(d, '2026-03-01', balance).state).not.toBe('unusual');
      }),
    );
  });
  it('totals = sum of all lines, whatever the category', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 200_000 }), { minLength: 1, maxLength: 12 }),
        (amounts) => {
          const d = empty({
            items: amounts.map((m, i) =>
              item(`p${i}`, `P${i}`, 'recurring', m, {
                dayOfMonth: 1 + (i % 28),
                category: `c${i % 3}`,
              }),
            ),
          });
          expect(flowBetween(d, '2025-12-31', '2026-01-31').expenses).toBe(
            amounts.reduce((s, m) => s + m, 0),
          );
        },
      ),
    );
  });
});
