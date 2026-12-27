import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  maxAffordableAmount,
  purchaseAdvice,
  simulate,
  simulationEnd,
  type BudgetData,
  type Purchase,
} from '../../../src/engine';
import { cents, cp, datasetA, empty, income, item } from './fixtures';

const TODAY = '2026-11-28';
const once = (euros: number, date = TODAY): Purchase => ({
  amount: cents(euros),
  date,
  mode: 'once',
});
const run = (p: Purchase, d: BudgetData = datasetA()) => simulate(d, p, TODAY)!;

describe('"Can I afford it?"', () => {
  it('yes as long as what is left covers the purchase, to the cent', () => {
    expect(run(once(300))).toMatchObject({
      verdict: 'yes',
      current: { before: cents(2590), after: cents(2290), cost: cents(300), payments: 1 },
      months: [],
    });
    expect(run(once(2590)).verdict).toBe('yes');
    expect(run(once(2591))).toMatchObject({ verdict: 'no', current: { after: cents(-1) } });
  });

  it('a purchase after the next pay is paid by that month only', () => {
    const s = run(once(1000, '2027-01-10'));
    expect(s.current).toBeUndefined();
    expect(s.months).toEqual([
      { month: '2027-01', before: cents(1415), after: cents(415), cost: cents(1000), payments: 1 },
    ]);
    expect(run(once(1416, '2027-01-10')).verdict).toBe('no');
  });

  it('a monthly expense weighs on every month', () => {
    const s = run({ amount: cents(50), date: TODAY, mode: 'recurring' });
    expect(s.current!.after).toBe(cents(2540));
    expect(s.months).toHaveLength(12);
    expect(s.months.every((m) => m.after === cents(1365))).toBe(true);
    expect(run({ amount: cents(1416), date: TODAY, mode: 'recurring' }).verdict).toBe('no');
  });

  it('installments: one per month between two pays, whatever day the budget month starts on', () => {
    for (const periodStartDay of [1, 15, 29]) {
      const d = datasetA();
      d.budget.periodStartDay = periodStartDay;
      const s = run({ amount: cents(3000), date: TODAY, mode: 'spread', installments: 3 }, d);
      expect(s.verdict).toBe('yes');
      expect(s.current!.after).toBe(cents(1590));
      expect(s.months.map((m) => [m.after, m.payments])).toEqual([
        [cents(415), 1],
        [cents(415), 1],
      ]);
    }
  });

  it('does not blame a purchase for a month it does not touch', () => {
    const d = datasetA();
    d.items.push(item('tax', 'Tax', 'one-off', cents(2000), { start: '2027-06-10' }));
    expect(run(once(300), d).verdict).toBe('yes');
  });

  it('a date up to the last balance moves to the day after it', () => {
    expect(run(once(10, '2026-11-01')).effectiveDate).toBe('2026-11-16');
  });

  it('is undefined without a balance or after the last month looked at', () => {
    const end = simulationEnd(datasetA(), TODAY)!;
    expect(end).toBe('2027-12-27');
    expect(simulate(datasetA(), once(1, end), TODAY)).toBeDefined();
    expect(simulate(datasetA(), once(1, '2027-12-28'), TODAY)).toBeUndefined();
    expect(simulate({ ...datasetA(), checkpoints: [] }, once(1), TODAY)).toBeUndefined();
  });

  it('refuses an invalid purchase', () => {
    expect(() => run({ ...once(1), amount: -5 })).toThrow(RangeError);
    expect(() => run({ ...once(1), amount: 1.5 })).toThrow(RangeError);
    expect(() => run({ ...once(1), mode: 'spread', installments: 0 })).toThrow(RangeError);
  });

  it('never changes the budget', () => {
    const d = datasetA();
    const before = structuredClone(d);
    run(once(5000), d);
    purchaseAdvice(d, once(5000), TODAY);
    expect(d).toEqual(before);
  });
});

describe('making a refused purchase pass', () => {
  it('nothing for a purchase that passes nor for a monthly expense', () => {
    expect(purchaseAdvice(datasetA(), once(300), TODAY)).toEqual([]);
    expect(purchaseAdvice(datasetA(), { ...once(5000), mode: 'recurring' }, TODAY)).toEqual([]);
  });

  it('proposes the fewest installments that pass', () => {
    // 3,000 in one go: more than any single pay leaves, so no later day.
    const advice = purchaseAdvice(datasetA(), once(3000), TODAY);
    expect(advice.map((a) => [a.kind, a.installments])).toEqual([['spread', 3]]);
  });

  it('proposes the first pay that covers it', () => {
    const d = { ...datasetA(), checkpoints: [cp('c', '2026-11-28', cents(1000))] };
    const later = purchaseAdvice(d, once(500), TODAY).find((a) => a.kind === 'later');
    expect(later!.date).toBe('2026-12-28');
  });

  it('property: every advice gives "yes", and fewer installments do not', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: cents(20000) }), (amount) => {
        const d = datasetA();
        for (const a of purchaseAdvice(d, { amount, date: TODAY, mode: 'once' }, TODAY)) {
          expect(simulate(d, a.purchase, TODAY)!.verdict).toBe('yes');
          if (a.kind === 'spread' && a.installments! > 2)
            expect(
              simulate(d, { ...a.purchase, installments: a.installments! - 1 }, TODAY)!.verdict,
            ).toBe('no');
        }
      }),
      { numRuns: 60 },
    );
  });
});

describe('the largest purchase that passes', () => {
  it('is what is left, before or after the next pay', () => {
    expect(maxAffordableAmount(datasetA(), TODAY, TODAY)).toBe(cents(2590));
    expect(maxAffordableAmount(datasetA(), '2027-01-10', TODAY)).toBe(cents(1415));
  });

  it('is more after a small income that comes later', () => {
    const d = empty({
      incomes: [income('salary', cents(2000), 28), income('b', cents(100), 20, { type: 'bonus' })],
      checkpoints: [cp('c', '2026-12-01', cents(50))],
    });
    expect(maxAffordableAmount(d, '2026-12-01', '2026-12-01')).toBe(cents(50));
    expect(maxAffordableAmount(d, '2026-12-21', '2026-12-01')).toBe(cents(150));
  });

  it('is undefined when nothing passes', () => {
    const d = { ...datasetA(), checkpoints: [cp('c', '2026-11-28', cents(-10000))] };
    expect(maxAffordableAmount(d, TODAY, TODAY)).toBeUndefined();
    expect(maxAffordableAmount(datasetA(), '2030-01-01', TODAY)).toBeUndefined();
  });
});
