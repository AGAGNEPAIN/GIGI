import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  maxAffordableAmount,
  purchaseAdvice,
  type Purchase,
  type Verdict,
} from '../../../src/engine';
import { simulateFromPurchase } from '../../../src/engine/simulation-from';
import { cents, datasetA, empty } from './fixtures';

const RANK: Record<Verdict, number> = { no: 0, tight: 1, yes: 2 };
const buy = (amount: number, date = '2026-11-20', extra: Partial<Purchase> = {}): Purchase => ({
  amount,
  date,
  mode: 'once',
  ...extra,
});
const verdictOf = (p: Purchase) => simulateFromPurchase(datasetA(), p).verdict;

describe('purchase advice on data set A', () => {
  it('has nothing to say when the verdict is already "yes"', () => {
    expect(purchaseAdvice(datasetA(), buy(cents(300)))).toEqual([]);
  });
  it('a "no" (700): proposes the fewest installments that give "yes" and the earliest day', () => {
    const advice = purchaseAdvice(datasetA(), buy(cents(700)));
    expect(advice.map((a) => a.kind)).toEqual(['spread', 'later']);
    const spread = advice[0]!;
    expect(spread.verdict).toBe('yes');
    expect(spread.purchase.mode).toBe('spread');
    // One installment fewer is not enough.
    if (spread.installments! > 2)
      expect(verdictOf({ ...spread.purchase, installments: spread.installments! - 1 })).not.toBe(
        'yes',
      );
    const later = advice[1]!;
    expect(later.date! > '2026-11-20').toBe(true);
    expect(verdictOf(later.purchase)).toBe('yes');
  });
  it('a "tight" (600) can be improved too', () => {
    const advice = purchaseAdvice(datasetA(), buy(cents(600)));
    expect(advice.length).toBeGreaterThan(0);
    for (const a of advice) expect(a.verdict).toBe('yes');
  });
  it('is deterministic', () => {
    expect(purchaseAdvice(datasetA(), buy(cents(700)))).toEqual(
      purchaseAdvice(datasetA(), buy(cents(700))),
    );
  });
  it('nothing for a monthly expense, without a balance, or out of the forecast', () => {
    expect(
      purchaseAdvice(datasetA(), buy(cents(700), '2026-11-20', { mode: 'recurring' })),
    ).toEqual([]);
    expect(purchaseAdvice(empty(), buy(cents(700)))).toEqual([]);
    expect(purchaseAdvice(datasetA(), buy(cents(700), '2031-01-01'))).toEqual([]);
  });
  it('an already spread purchase only proposes more installments', () => {
    const advice = purchaseAdvice(
      datasetA(),
      buy(cents(1200), '2026-11-20', { mode: 'spread', installments: 2 }),
    );
    for (const a of advice.filter((x) => x.kind === 'spread'))
      expect(a.installments!).toBeGreaterThan(2);
  });
  it('proposes "tight" installments when no number of installments gives "yes"', () => {
    // 12 installments of 1000 are still too much for a 25 EUR margin, a later day does not help either.
    const d = datasetA();
    const advice = purchaseAdvice(d, buy(cents(5000)));
    for (const a of advice)
      expect(RANK[simulateFromPurchase(d, a.purchase).verdict]).toBeGreaterThan(RANK.no);
  });
});

describe('purchase advice properties', () => {
  it('applied, an advice really gives a better verdict, with the same amount', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 100, max: 400_000 }),
        fc.integer({ min: 0, max: 40 }),
        fc.constantFrom<Purchase['mode']>('once', 'spread'),
        fc.integer({ min: 2, max: 5 }),
        (amount, offset, mode, n) => {
          const d = datasetA();
          const date = `2026-11-${String(10 + (offset % 18))}`;
          const purchase = buy(amount, date, mode === 'spread' ? { mode, installments: n } : {});
          const before = verdictOf(purchase);
          const advice = purchaseAdvice(d, purchase);
          if (before === 'yes') return advice.length === 0;
          for (const a of advice) {
            if (a.purchase.amount !== amount) return false;
            const after = simulateFromPurchase(d, a.purchase).verdict;
            if (after !== a.verdict || RANK[after] <= RANK[before]) return false;
          }
          return true;
        },
      ),
      { numRuns: 60 },
    );
    // Many simulations: more than the default 5 s on a busy machine.
  }, 30_000);
  it('the proposed installment count is the smallest that does the job', () => {
    fc.assert(
      fc.property(fc.integer({ min: 61_000, max: 300_000 }), (amount) => {
        const d = datasetA();
        const advice = purchaseAdvice(d, buy(amount)).find((a) => a.kind === 'spread');
        if (!advice) return true;
        for (let n = 2; n < advice.installments!; n++)
          if (RANK[verdictOf({ ...advice.purchase, installments: n })] >= RANK[advice.verdict])
            return false;
        return true;
      }),
      { numRuns: 40 },
    );
  });
});

describe('maxAffordableAmount', () => {
  it('is the largest one-off amount that still gives "yes"', () => {
    for (const date of ['2026-11-20', '2026-12-05', '2027-03-01']) {
      const max = maxAffordableAmount(datasetA(), date);
      expect(max).toBeDefined();
      expect(verdictOf(buy(max!, date))).toBe('yes');
      expect(verdictOf(buy(max! + 1, date))).not.toBe('yes');
    }
  });
  it('is undefined without a balance or out of the forecast', () => {
    expect(maxAffordableAmount(empty(), '2026-11-20')).toBeUndefined();
    expect(maxAffordableAmount(datasetA(), '2031-01-01')).toBeUndefined();
  });
});
