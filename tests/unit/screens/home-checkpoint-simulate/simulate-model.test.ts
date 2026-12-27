import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { fictionalBudget } from '../../../../src/demo/fiction';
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
  simulateOutcome,
  affordableUpTo,
  type SimulateInput,
} from '../../../../src/ui/screens/home-checkpoint-simulate/simulate-model';

const TODAY = '2026-11-28';
const DAY = TODAY;
const once = (amount: number | undefined, date = DAY) => ({ amount, date, mode: 'once' as const });
const outcome = (input: SimulateInput, d = fictionalBudget()) => simulateOutcome(d, input, TODAY);
function view(input: SimulateInput, d = fictionalBudget()) {
  const o = outcome(input, d);
  if (o.kind !== 'ready') throw new Error(`no verdict: ${o.kind}`);
  return o.view;
}

describe('verdicts with the fiction data (the amounts used by the flow map)', () => {
  it('300 € is "yes": 2,290 € and 76 € a day would be left', () => {
    expect(view(once(30000))).toMatchObject({
      verdict: 'yes',
      nextIncome: { date: '2026-12-28', type: 'base' },
      current: {
        before: 259000,
        after: 229000,
        perDayBefore: 8600,
        perDayAfter: 7600,
        cost: 30000,
        payments: 1,
      },
      later: undefined,
      missing: undefined,
      moved: false,
    });
  });
  it('3,000 € is "no": 410 € would be missing before the pay', () => {
    expect(view(once(300000))).toMatchObject({
      verdict: 'no',
      current: { after: -41000, perDayAfter: 0 },
      missing: { amount: 41000, when: { kind: 'current' }, covered: false },
    });
  });
  it('says when the authorised overdraft would cover it, still with a "no"', () => {
    const d = fictionalBudget();
    d.budget.overdraft = 50000;
    const v = view(once(300000), d);
    expect(v.verdict).toBe('no');
    expect(v.missing!.covered).toBe(true);
  });
  it('a purchase after the pay names the month that pays for it', () => {
    const v = view(once(150000, '2027-01-10'));
    expect(v.current).toBeUndefined();
    expect(v.later).toMatchObject({ count: 1, first: '2027-01', before: 141500, after: -8500 });
    expect(v.missing).toMatchObject({ amount: 8500, when: { kind: 'month', month: '2027-01' } });
  });
  it('a monthly payment weighs on every month', () => {
    const v = view({ amount: 5000, date: DAY, mode: 'recurring' });
    expect(v.current!.after).toBe(254000);
    expect(v.later).toMatchObject({ count: 12, before: 141500, after: 136500 });
    expect(view({ amount: 200000, date: DAY, mode: 'recurring' }).missing!.when).toEqual({
      kind: 'every',
    });
  });
});

describe('the form', () => {
  it('shows nothing without a positive amount or without a balance', () => {
    for (const amount of [undefined, 0, -500]) expect(outcome(once(amount)).kind).toBe('empty');
    expect(outcome(once(1000), { ...fictionalBudget(), checkpoints: [] }).kind).toBe('empty');
  });
  it('a purchase dated up to the last balance is moved to the day after it, and says so', () => {
    expect(view(once(30000, '2026-11-10'))).toMatchObject({
      moved: true,
      effectiveDate: '2026-11-16',
    });
  });
  it('a purchase after the months looked at is out of range, never a false "yes"', () => {
    expect(outcome(once(30000, '2028-01-15'))).toEqual({
      kind: 'out-of-range',
      lastDay: '2027-12-27',
    });
    expect(outcome(once(30000, '2027-12-27')).kind).toBe('ready');
  });
  it('gives the largest amount that passes', () => {
    expect(affordableUpTo(fictionalBudget(), DAY, TODAY)).toBe(259000);
    expect(view(once(259000)).verdict).toBe('yes');
    expect(view(once(259001)).verdict).toBe('no');
  });
  it('never changes the data (the purchase is a throwaway scenario)', () => {
    const d = fictionalBudget();
    const before = JSON.stringify(d);
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5_000_000 }),
        fc.constantFrom('once' as const, 'recurring' as const, 'spread' as const),
        (amount, mode) => {
          outcome({ amount, date: DAY, mode, installments: 3 }, d);
          expect(JSON.stringify(d)).toBe(before);
        },
      ),
      { numRuns: 25 },
    );
  });
});

describe('spreading a purchase', () => {
  it('3,000 € over 3 months passes: 1,590 € left, then 415 € for two months', () => {
    const v = view({ amount: 300000, date: DAY, mode: 'spread', installments: 3 });
    expect(v.verdict).toBe('yes');
    expect(v.current).toMatchObject({ after: 159000, perDayAfter: 5300, cost: 100000 });
    expect(v.later).toMatchObject({ count: 2, first: '2027-01', after: 41500 });
  });
  it('spreading never leaves less before the pay', () => {
    const single = view(once(60000));
    for (const installments of INSTALLMENT_CHOICES)
      expect(
        view({ amount: 60000, date: DAY, mode: 'spread', installments }).current!.after,
      ).toBeGreaterThan(single.current!.after);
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
      '/items/new?amount=60000&date=2026-11-28&mode=once',
    );
    expect(itemLink({ amount: 60000, date: DAY, mode: 'recurring' })).toBe(
      '/items/new?amount=60000&date=2026-11-28&mode=recurring',
    );
    expect(itemLink({ amount: 60000, date: DAY, mode: 'spread', installments: 4 })).toBe(
      '/items/new?amount=60000&date=2026-11-28&mode=spread&installments=4',
    );
  });
  it('goes back to the form with the same purchase', () => {
    expect(simulateLink({ amount: 60000, date: DAY, mode: 'once' })).toBe(
      '/simulate?amount=60000&date=2026-11-28',
    );
    expect(simulateLink({ amount: 60000, date: DAY, mode: 'recurring' })).toBe(
      '/simulate?amount=60000&date=2026-11-28&mode=recurring',
    );
    expect(simulateLink({ amount: 60000, date: DAY, mode: 'once' }, '/simulate/spread')).toBe(
      '/simulate/spread?amount=60000&date=2026-11-28',
    );
  });
});

describe('"Pour que ça passe" suggestions', () => {
  const suggest = (input: SimulateInput, d = fictionalBudget(), path?: '/simulate/spread') =>
    simulateSuggestions(d, input, TODAY, path);
  /** 1,000 € on 28 Nov, the salary of the day included: little is left before the next one. */
  const low = () => {
    const d = fictionalBudget();
    return { ...d, checkpoints: [{ id: 'c', date: TODAY, amount: 100000 }] };
  };
  it('none for "yes", for an empty form or for a monthly expense', () => {
    expect(suggest(once(30000))).toEqual([]);
    expect(suggest(once(undefined))).toEqual([]);
    expect(suggest({ amount: 700000, date: DAY, mode: 'recurring' })).toEqual([]);
  });
  it('installments, with the link that opens them', () => {
    expect(suggest(once(300000))).toEqual([
      {
        kind: 'spread',
        installments: 3,
        installmentAmount: 100000,
        approximate: false,
        link: '/simulate/spread?amount=300000&date=2026-11-28&installments=3',
      },
    ]);
  });
  it('a later day is a pay day, and its link leads to a "yes"', () => {
    const [later] = suggest(once(50000), low());
    expect(later).toMatchObject({
      kind: 'later',
      date: '2026-12-28',
      pay: { label: 'Salaire', type: 'base' },
      link: '/simulate?amount=50000&date=2026-12-28',
    });
    expect(view(once(50000, '2026-12-28'), low()).verdict).toBe('yes');
  });
  it('on the spread screen a later day keeps the installments and the path', () => {
    const list = suggest(
      { amount: 70000, date: DAY, mode: 'spread', installments: 2 },
      low(),
      '/simulate/spread',
    );
    expect(list.find((x) => x.kind === 'later')!.link).toBe(
      '/simulate/spread?amount=70000&date=2026-12-28&installments=2',
    );
    for (const x of list.filter((y) => y.kind === 'spread'))
      expect(x.installments).toBeGreaterThan(2);
  });
  it('shows the current number of installments among the choices, even an unusual one', () => {
    expect(installmentChoices(3)).toEqual([2, 3, 4, 6]);
    expect(installmentChoices(5)).toEqual([2, 3, 4, 5, 6]);
    expect(installmentChoices(9)).toEqual([2, 3, 4, 6, 9]);
  });
});
