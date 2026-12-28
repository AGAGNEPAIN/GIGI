import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  monthIndex,
  monthOf,
  occurrencesBetween,
  validateBudgetData,
  type BudgetData,
  type Day,
} from '../../../../src/engine';
import {
  buildBudget,
  firstDueStart,
  hasAnyAmount,
  initialState,
  needsMonth,
  periodicityStep,
  sanitizeState,
  setEnd,
  stateFromBudget,
  upsertAnnual,
  upsertCharge,
  upsertIncome,
  validateStep,
  type EntryPeriodicity,
  type OnboardingState,
} from '../../../../src/ui/screens/onboarding/onboarding-state';
import { nextRadioIndex } from '../../../../src/ui/screens/onboarding/radio-keys';

const TODAY = '2026-11-28';

function baseState(): OnboardingState {
  let s: OnboardingState = { ...initialState('fr-FR'), balance: 100000 };
  s = upsertIncome(s, {
    id: 'salary',
    label: 'Salaire',
    amount: 240000,
    day: 28,
    periodicity: 'monthly',
    type: 'base',
  });
  return s;
}
const withCharge = (
  s: OnboardingState,
  periodicity: EntryPeriodicity,
  month: number | undefined,
  day: number,
  id = 'ins',
): OnboardingState =>
  upsertCharge(s, {
    id,
    label: 'Assurance auto',
    category: 'Assurances',
    amount: 60000,
    day,
    periodicity,
    ...(month !== undefined ? { month } : {}),
  });

const datesOf = (data: BudgetData, id: string, from: Day, to: Day): Day[] =>
  occurrencesBetween(data, from, to)
    .filter((o) => o.itemId === id && o.date !== undefined)
    .map((o) => o.date as Day);

describe('firstDueStart', () => {
  it('is the first of the month of the next due date on or after the anchor', () => {
    expect(firstDueStart('2026-11-28', 3, 15)).toBe('2027-03-01');
    expect(firstDueStart('2026-11-28', 12, 15)).toBe('2026-12-01');
    expect(firstDueStart('2026-11-28', 11, 28)).toBe('2026-11-01');
    expect(firstDueStart('2026-11-28', 11, 15)).toBe('2027-11-01');
    // Quarterly: a due month whose day has passed continues the cycle (Nov, Feb, May, Aug), it does not skip a year.
    expect(firstDueStart('2026-11-28', 11, 5, 3)).toBe('2027-02-01');
    expect(firstDueStart('2026-11-28', 2, 15, 3)).toBe('2027-02-01');
    expect(firstDueStart('2026-11-28', 12, 15, 3)).toBe('2026-12-01');
    expect(firstDueStart('2026-11-28', 1, 10, 3)).toBe('2027-01-01');
  });
  it('clamps the day to the end of a short month', () => {
    expect(firstDueStart('2026-11-28', 2, 31)).toBe('2027-02-01');
    expect(firstDueStart('2027-02-28', 2, 31)).toBe('2027-02-01');
  });
});

describe('due month of quarterly and yearly entries', () => {
  it('places a yearly charge due in March at 2027-03-15 and nothing before (review example)', () => {
    const data = buildBudget(withCharge(baseState(), 'yearly', 3, 15), TODAY);
    expect(validateBudgetData(data)).toEqual([]);
    expect(datesOf(data, 'ins', '2020-01-01', '2030-12-31').slice(0, 3)).toEqual([
      '2027-03-15',
      '2028-03-15',
      '2029-03-15',
    ]);
    expect(datesOf(data, 'ins', TODAY, '2027-03-14')).toEqual([]);
    expect(data.items.find((i) => i.id === 'ins')!.start).toBe('2027-03-01');
  });
  it('steps a quarterly charge by three months from its due month', () => {
    const data = buildBudget(withCharge(baseState(), 'quarterly', 2, 31), TODAY);
    // The cycle is Feb, May, Aug, Nov: with today on 28 Nov 2026 the first hit is the 30 Nov 2026.
    expect(datesOf(data, 'ins', '2020-01-01', '2027-12-31')).toEqual([
      '2026-11-30',
      '2027-02-28',
      '2027-05-31',
      '2027-08-31',
      '2027-11-30',
    ]);
  });
  it('places a yearly income at its due month too', () => {
    const s = upsertIncome(baseState(), {
      id: 'bonus',
      label: 'Prime',
      amount: 100000,
      day: 10,
      periodicity: 'yearly',
      month: 6,
      type: 'bonus',
    });
    const data = buildBudget(s, TODAY);
    const dates = occurrencesBetween(data, '2020-01-01', '2029-12-31')
      .filter((o) => o.itemId === 'bonus')
      .map((o) => o.date);
    expect(dates.slice(0, 2)).toEqual(['2027-06-10', '2028-06-10']);
  });
  it('keeps a monthly entry starting at the budget start', () => {
    const data = buildBudget(withCharge(baseState(), 'monthly', undefined, 5), TODAY);
    // The month starts on the 28th: the budget starts with the period that contains today.
    expect(data.items.find((i) => i.id === 'ins')!.start).toBe('2026-11-28');
  });
  it('leaves annual amounts (one-off) unaffected', () => {
    const s = upsertAnnual(withCharge(baseState(), 'yearly', 3, 15), {
      id: 'tax',
      label: 'Taxe',
      category: 'Impôts',
      amount: 50000,
      month: 9,
      day: 15,
      spread: null,
    });
    const data = buildBudget(s, TODAY);
    expect(data.items.find((i) => i.id === 'tax')!.start).toBe('2027-09-15');
  });
  it('requires the month for a non-monthly entry', () => {
    expect(needsMonth({ periodicity: 'monthly' })).toBe(false);
    expect(needsMonth({ periodicity: 'yearly' })).toBe(true);
    expect(needsMonth({ periodicity: 'quarterly', month: 13 })).toBe(true);
    expect(needsMonth({ periodicity: 'quarterly', month: 12 })).toBe(false);
    expect(
      validateStep('fixed-charges', withCharge(baseState(), 'yearly', undefined, 15), TODAY),
    ).toEqual(['charge-invalid']);
    expect(validateStep('fixed-charges', withCharge(baseState(), 'yearly', 3, 15), TODAY)).toEqual(
      [],
    );
    const income = upsertIncome(baseState(), {
      label: 'Prime',
      amount: 5,
      day: 3,
      periodicity: 'yearly',
      type: 'bonus',
    });
    expect(validateStep('income', income, TODAY)).toEqual(['income-invalid']);
  });
  it('reads the month back from a draft and ignores a damaged one', () => {
    const s = withCharge(baseState(), 'yearly', 3, 15);
    expect(sanitizeState(JSON.parse(JSON.stringify(s))).charges[0]!.month).toBe(3);
    const bad = JSON.parse(JSON.stringify(s));
    bad.charges[0].month = 99;
    expect(sanitizeState(bad).charges[0]!.month).toBeUndefined();
  });
  it('leaves out a charge that ends before its first due date', () => {
    const s = setEnd(withCharge(baseState(), 'yearly', 3, 15), 'ins', '2027-01-31');
    const data = buildBudget(s, TODAY);
    expect(data.items.find((i) => i.id === 'ins')).toBeUndefined();
    expect(validateBudgetData(data)).toEqual([]);
  });
  it.each(['monthly', 'quarterly', 'yearly'] as const)(
    'leaves out a %s charge that ended before the budget starts',
    (periodicity) => {
      const month = periodicity === 'monthly' ? undefined : 3;
      const s = setEnd(withCharge(baseState(), periodicity, month, 15), 'ins', '2026-10-15');
      const data = buildBudget(s, TODAY);
      expect(data.items.find((i) => i.id === 'ins')).toBeUndefined();
      expect(validateBudgetData(data)).toEqual([]);
    },
  );

  describe('existing budget', () => {
    const settings = { language: 'fr', lockEnabled: false };
    it.each(['monthly', 'yearly'] as const)(
      'keeps a finished %s charge finished, with its history',
      (periodicity) => {
        const month = periodicity === 'monthly' ? undefined : 12;
        const first = setEnd(withCharge(baseState(), periodicity, month, 15), 'ins', '2027-01-31');
        const data = buildBudget(first, TODAY);
        const before = data.items.find((i) => i.id === 'ins')!;
        const later = '2027-06-10';
        const state = stateFromBudget(data, settings, 'fr-FR', undefined, later);
        const again = buildBudget(state, later, data);
        expect(again.items.find((i) => i.id === 'ins')).toMatchObject({
          start: before.start,
          end: '2027-01-31',
        });
        expect(validateBudgetData(again)).toEqual([]);
      },
    );
    it('reads the due month back and rebuilds the same schedule', () => {
      const data = buildBudget(withCharge(baseState(), 'yearly', 3, 15), TODAY);
      const state = stateFromBudget(data, settings, 'fr-FR', undefined, TODAY);
      expect(state.charges.find((c) => c.id === 'ins')).toMatchObject({
        periodicity: 'yearly',
        month: 3,
      });
      expect(validateStep('fixed-charges', state, TODAY)).toEqual([]);
      const again = buildBudget(state, TODAY, data);
      expect(again.items.find((i) => i.id === 'ins')!.start).toBe('2027-03-01');
    });
    it('reads a quarterly charge as its next due month', () => {
      const data = buildBudget(withCharge(baseState(), 'quarterly', 2, 10), TODAY);
      const month = (today: Day) =>
        stateFromBudget(data, settings, 'fr-FR', undefined, today).charges[0]!.month;
      expect(month(TODAY)).toBe(2);
      expect(month('2027-03-01')).toBe(5);
    });
    it('moves the schedule when the due month changes', () => {
      const data = buildBudget(withCharge(baseState(), 'yearly', 3, 15), TODAY);
      const changed = withCharge(
        stateFromBudget(data, settings, 'fr-FR', undefined, TODAY),
        'yearly',
        7,
        15,
      );
      const again = buildBudget(changed, TODAY, data);
      expect(datesOf(again, 'ins', TODAY, '2028-12-31')).toEqual(['2027-07-15', '2028-07-15']);
    });
  });

  it('property: no non-monthly entry has an occurrence before its chosen month', () => {
    const arb = fc.record({
      today: fc
        .tuple(
          fc.integer({ min: 2024, max: 2030 }),
          fc.integer({ min: 1, max: 12 }),
          fc.integer({ min: 1, max: 28 }),
        )
        .map(([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`),
      periodicity: fc.constantFrom<EntryPeriodicity>('quarterly', 'yearly'),
      month: fc.integer({ min: 1, max: 12 }),
      day: fc.integer({ min: 1, max: 31 }),
      earlierDaysBack: fc.option(fc.integer({ min: 31, max: 150 }), { nil: null }),
    });
    fc.assert(
      fc.property(arb, ({ today, periodicity, month, day, earlierDaysBack }) => {
        const state = withCharge(baseState(), periodicity, month, day);
        const s: OnboardingState = {
          ...state,
          earlier:
            earlierDaysBack === null
              ? null
              : {
                  amount: 50000,
                  date: new Date(Date.parse(`${today}T12:00:00Z`) - earlierDaysBack * 86400000)
                    .toISOString()
                    .slice(0, 10),
                },
        };
        const data = buildBudget(s, today);
        const anchor = data.checkpoints.map((c) => c.date).sort()[0]!;
        const first = Number(anchor.slice(0, 4));
        const dates = datesOf(data, 'ins', `${first}-01-01`, `${first + 30}-12-31`);
        expect(dates.length).toBeGreaterThan(0);
        const step = periodicityStep(periodicity);
        for (const d of dates) {
          expect(d >= anchor).toBe(true);
          expect((Number(d.slice(5, 7)) - month + 120) % step).toBe(0);
        }
        // The first hit is the first date of the cycle that is not before the anchor: at most one period later.
        expect(monthIndex(monthOf(dates[0]!)) - monthIndex(monthOf(anchor))).toBeLessThanOrEqual(
          step,
        );
      }),
      { numRuns: 300 },
    );
  });
});

describe('hasAnyAmount', () => {
  it('is false for a fresh state and true once any amount exists', () => {
    const fresh = initialState('fr-FR');
    expect(hasAnyAmount(fresh)).toBe(false);
    expect(hasAnyAmount({ ...fresh, balance: 0 })).toBe(true);
    expect(
      hasAnyAmount(
        upsertIncome(fresh, {
          label: 'S',
          amount: 1,
          day: 1,
          periodicity: 'monthly',
          type: 'base',
        }),
      ),
    ).toBe(true);
    expect(hasAnyAmount(withCharge(fresh, 'monthly', undefined, 1))).toBe(true);
    expect(
      hasAnyAmount(
        upsertAnnual(fresh, {
          label: 'A',
          category: 'c',
          amount: 1,
          month: 1,
          day: 1,
          spread: null,
        }),
      ),
    ).toBe(true);
    expect(hasAnyAmount({ ...fresh, earlier: { amount: 1, date: '2026-01-01' } })).toBe(true);
    expect(
      hasAnyAmount({
        ...fresh,
        sharing: { ...fresh.sharing, shares: [{ itemId: 'x', otherRateBp: 1 }] },
      }),
    ).toBe(true);
  });
});

describe('number format in an existing budget', () => {
  it('is read back from the settings, with a fallback on the locale', () => {
    const data = buildBudget(baseState(), TODAY);
    const read = (numberFormat?: string) =>
      stateFromBudget(data, { language: 'fr', lockEnabled: false, numberFormat }, 'fr-FR')
        .numberFormat;
    expect(read('de-DE')).toBe('de-DE');
    expect(read('nope')).toBe('fr-FR');
    expect(read(undefined)).toBe('fr-FR');
  });
});

describe('radio keys', () => {
  it('moves forward and backward with wrapping, and ignores other keys', () => {
    expect(nextRadioIndex('ArrowDown', 0, 3)).toBe(1);
    expect(nextRadioIndex('ArrowRight', 2, 3)).toBe(0);
    expect(nextRadioIndex('ArrowUp', 0, 3)).toBe(2);
    expect(nextRadioIndex('ArrowLeft', 1, 3)).toBe(0);
    expect(nextRadioIndex('Enter', 1, 3)).toBeUndefined();
    expect(nextRadioIndex('ArrowDown', 0, 0)).toBeUndefined();
  });
});
