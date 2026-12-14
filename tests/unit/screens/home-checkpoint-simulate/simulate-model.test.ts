import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { type BudgetData } from '../../../../src/engine';
import { fictionalBudget, fictionalBudgetWithoutProvision } from '../../../../src/demo/fiction';
import {
  INSTALLMENT_CHOICES,
  installmentPlan,
  itemLink,
  parseQueryAmount,
  parseQueryDay,
  parseQueryInstallments,
  parseQueryMode,
  simulateLink,
  simulateSuggestions,
  installmentChoices,
  simulateView,
} from '../../../../src/ui/screens/home-checkpoint-simulate/simulate-model';

const DAY = '2026-11-20';
const once = (amount: number | undefined, date = DAY) => ({ amount, date, mode: 'once' as const });

describe('verdicts with the fiction data (the amounts used by the flow map)', () => {
  const d = fictionalBudget();
  it('300 € is "yes", 600 € is "tight", 700 € is "no" (all dated 20 Nov)', () => {
    expect(simulateView(d, once(30000))!.verdict).toBe('yes');
    expect(simulateView(d, once(60000))!.verdict).toBe('tight');
    expect(simulateView(d, once(70000))!.verdict).toBe('no');
  });
  it('gives the lowest balance and its day for each verdict', () => {
    expect(simulateView(d, once(30000))!.low).toEqual({ date: '2026-11-27', balance: 35504 });
    expect(simulateView(d, once(60000))!.low).toEqual({ date: '2026-11-27', balance: 5504 });
    expect(simulateView(d, once(70000))!.low).toEqual({ date: '2026-11-27', balance: -4496 });
  });
  it('proposes the first day it fits for a "no", and none otherwise', () => {
    expect(simulateView(d, once(70000))!.suggestedDate).toBe('2026-11-28');
    expect(simulateView(d, once(60000))!.suggestedDate).toBeUndefined();
    expect(simulateView(d, once(30000))!.suggestedDate).toBeUndefined();
  });
  it('the lowest balance without the purchase stays the same whatever the amount', () => {
    const a = simulateView(d, once(30000))!.lowWithout;
    const b = simulateView(d, once(70000))!.lowWithout;
    expect(a).toEqual(b);
    expect(a).toEqual({ date: '2026-11-27', balance: 65504 });
  });
  it('uses the provision of 33 € a day and says it is reliable', () => {
    const v = simulateView(d, once(30000))!;
    expect(v.dailyRate).toBe(3300);
    expect(v.provision).toBe('active');
  });
});

describe('without a provision', () => {
  it('flags the result as less reliable (one balance only)', () => {
    const v = simulateView(fictionalBudgetWithoutProvision(), once(60000))!;
    expect(v.provision).toBe('missing');
    expect(v.dailyRate).toBe(0);
    expect(v.verdict).toBe('yes');
  });
  it('tells a disabled provision from a missing one', () => {
    const d = fictionalBudget();
    const off: BudgetData = { ...d, budget: { ...d.budget, provisionEnabled: false } };
    expect(simulateView(off, once(60000))!.provision).toBe('disabled');
  });
});

describe('the form', () => {
  const d = fictionalBudget();
  it('shows nothing without an amount, with zero or with a negative amount', () => {
    expect(simulateView(d, once(undefined))).toBeUndefined();
    expect(simulateView(d, once(0))).toBeUndefined();
    expect(simulateView(d, once(-500))).toBeUndefined();
  });
  it('shows nothing without a balance to start from', () => {
    expect(simulateView({ ...d, checkpoints: [] }, once(1000))).toBeUndefined();
  });
  it('a purchase dated before the last balance is moved to the day after it', () => {
    expect(simulateView(d, once(30000, '2026-11-01'))!.effectiveDate).toBe('2026-11-16');
  });
  it('a monthly payment weighs more than a single one', () => {
    const single = simulateView(d, once(10000))!;
    const monthly = simulateView(d, { amount: 10000, date: DAY, mode: 'recurring' })!;
    expect(monthly.low.balance).toBeLessThan(single.low.balance);
  });
  it('the zoom starts on the purchase day and contains the lowest point', () => {
    for (const amount of [30000, 70000, 250000]) {
      const v = simulateView(d, once(amount))!;
      expect(v.withPurchase[0]!.date).toBe(DAY);
      expect(v.withPurchase).toHaveLength(v.withoutPurchase.length);
      expect(v.withPurchase[v.lowIndex]!.date).toBe(v.low.date);
      expect(v.withPurchase.length).toBeGreaterThanOrEqual(15);
    }
  });
  it('the curve with the purchase is never above the curve without it', () => {
    const v = simulateView(d, once(70000))!;
    v.withPurchase.forEach((p, i) =>
      expect(p.balance).toBeLessThanOrEqual(v.withoutPurchase[i]!.balance),
    );
  });
  it('never changes the data (the purchase is a throwaway scenario)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5_000_000 }),
        fc.constantFrom('once', 'recurring', 'spread'),
        (amount, mode) => {
          const before = JSON.stringify(d);
          simulateView(d, { amount, date: DAY, mode, installments: 3 });
          expect(JSON.stringify(d)).toBe(before);
        },
      ),
      { numRuns: 25 },
    );
  });
});

describe('spreading a purchase', () => {
  const d = fictionalBudget();
  it('the milder verdict: spreading 600 € never makes the lowest balance worse', () => {
    const rank = { no: 0, tight: 1, yes: 2 } as const;
    const single = simulateView(d, once(60000))!;
    for (const n of INSTALLMENT_CHOICES) {
      const v = simulateView(d, { amount: 60000, date: DAY, mode: 'spread', installments: n })!;
      expect(v.low.balance).toBeGreaterThanOrEqual(single.low.balance);
      expect(rank[v.verdict]).toBeGreaterThanOrEqual(rank[single.verdict]);
    }
  });
  it('600 € over 3 months passes with the fiction data', () => {
    const v = simulateView(d, { amount: 60000, date: DAY, mode: 'spread', installments: 3 })!;
    expect(v.verdict).toBe('yes');
    expect(v.low).toEqual({ date: '2027-01-27', balance: 26101 });
  });
  it('the zoom reaches the last installment', () => {
    const v = simulateView(d, { amount: 60000, date: DAY, mode: 'spread', installments: 6 })!;
    expect(v.withPurchase.at(-1)!.date >= '2027-04-20').toBe(true);
  });
  it('splits into equal parts, the cents going to the first ones', () => {
    expect(installmentPlan(60000, 3)).toEqual({
      parts: [20000, 20000, 20000],
      first: 20000,
      last: 20000,
      equal: true,
    });
    expect(installmentPlan(10000, 3)).toEqual({
      parts: [3334, 3333, 3333],
      first: 3334,
      last: 3333,
      equal: false,
    });
  });
  it('property: the parts add up to the amount', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10_000_000 }),
        fc.constantFrom(...INSTALLMENT_CHOICES),
        (amount, n) => {
          const p = installmentPlan(amount, n);
          expect(p.parts).toHaveLength(n);
          expect(p.parts.reduce((x, y) => x + y, 0)).toBe(amount);
          expect(p.first - p.last).toBeLessThanOrEqual(1);
          expect(p.parts.every((x) => x === p.first || x === p.last)).toBe(true);
        },
      ),
    );
  });
});

describe('query parameters', () => {
  it('reads a positive amount in minor units', () => {
    expect(parseQueryAmount('60000')).toBe(60000);
    expect(parseQueryAmount('0')).toBeUndefined();
    expect(parseQueryAmount('-5')).toBeUndefined();
    expect(parseQueryAmount('12.5')).toBeUndefined();
    expect(parseQueryAmount('abc')).toBeUndefined();
    expect(parseQueryAmount(undefined)).toBeUndefined();
    expect(parseQueryAmount('99999999999999999999')).toBeUndefined();
  });
  it('reads a real day only', () => {
    expect(parseQueryDay('2026-11-20')).toBe('2026-11-20');
    expect(parseQueryDay('2026-02-30')).toBeUndefined();
    expect(parseQueryDay('2026-13-01')).toBeUndefined();
    expect(parseQueryDay('20/11/2026')).toBeUndefined();
    expect(parseQueryDay(undefined)).toBeUndefined();
    expect(parseQueryDay('2028-02-29')).toBe('2028-02-29');
  });
  it('reads the mode and the number of installments with safe defaults', () => {
    expect(parseQueryMode('recurring')).toBe('recurring');
    expect(parseQueryMode('spread')).toBe('spread');
    expect(parseQueryMode('x')).toBe('once');
    expect(parseQueryInstallments('6')).toBe(6);
    expect(parseQueryInstallments('5')).toBe(5);
    expect(parseQueryInstallments('12')).toBe(12);
    expect(parseQueryInstallments('13')).toBe(3);
    expect(parseQueryInstallments('1')).toBe(3);
    expect(parseQueryInstallments('2.5')).toBe(3);
    expect(parseQueryInstallments(undefined)).toBe(3);
  });
});

describe('links', () => {
  it('"Ajouter comme poste" carries the amount, the date and the mode', () => {
    expect(itemLink({ amount: 60000, date: DAY, mode: 'once' })).toBe(
      '/items/new?amount=60000&date=2026-11-20&mode=once',
    );
    expect(itemLink({ amount: 60000, date: DAY, mode: 'recurring' })).toBe(
      '/items/new?amount=60000&date=2026-11-20&mode=recurring',
    );
    expect(itemLink({ amount: 60000, date: DAY, mode: 'spread', installments: 4 })).toBe(
      '/items/new?amount=60000&date=2026-11-20&mode=spread&installments=4',
    );
  });
  it('goes back to the form with the same purchase', () => {
    expect(simulateLink({ amount: 60000, date: DAY, mode: 'once' })).toBe(
      '/simulate?amount=60000&date=2026-11-20',
    );
    expect(simulateLink({ amount: 60000, date: DAY, mode: 'recurring' })).toBe(
      '/simulate?amount=60000&date=2026-11-20&mode=recurring',
    );
    expect(simulateLink({ amount: 60000, date: DAY, mode: 'once' }, '/simulate/spread')).toBe(
      '/simulate/spread?amount=60000&date=2026-11-20',
    );
  });
});

describe('"Pour que ça passe" suggestions', () => {
  const d = fictionalBudget();
  it('none for "yes", for an empty form or for a monthly expense', () => {
    expect(simulateSuggestions(d, once(30000))).toEqual([]);
    expect(simulateSuggestions(d, once(undefined))).toEqual([]);
    expect(simulateSuggestions(d, { amount: 70000, date: DAY, mode: 'recurring' })).toEqual([]);
  });
  it('a "no": installments and a later day, with the links that open them', () => {
    const [spread, later] = simulateSuggestions(d, once(70000));
    expect(spread).toMatchObject({
      kind: 'spread',
      installments: 3,
      verdict: 'yes',
      approximate: true,
    });
    expect(spread!.link).toBe('/simulate/spread?amount=70000&date=2026-11-20&installments=3');
    expect(later).toMatchObject({ kind: 'later', date: '2026-12-28', verdict: 'yes' });
    expect(later!.link).toBe('/simulate?amount=70000&date=2026-12-28');
    // The link really leads to a "yes".
    expect(simulateView(d, once(70000, '2026-12-28'))!.verdict).toBe('yes');
    expect(
      simulateView(d, { amount: 70000, date: DAY, mode: 'spread', installments: 3 })!.verdict,
    ).toBe('yes');
  });
  it('on the spread screen a later day keeps the installments and the path', () => {
    const list = simulateSuggestions(
      d,
      { amount: 70000, date: DAY, mode: 'spread', installments: 2 },
      '/simulate/spread',
    );
    for (const s of list.filter((x) => x.kind === 'later'))
      expect(s.link).toBe(`/simulate/spread?amount=70000&date=${s.date}&installments=2`);
    for (const s of list.filter((x) => x.kind === 'spread'))
      expect(s.installments).toBeGreaterThan(2);
  });
  it('shows the current number of installments among the choices, even an unusual one', () => {
    expect(installmentChoices(3)).toEqual([2, 3, 4, 6]);
    expect(installmentChoices(5)).toEqual([2, 3, 4, 5, 6]);
    expect(installmentChoices(9)).toEqual([2, 3, 4, 6, 9]);
  });
});
