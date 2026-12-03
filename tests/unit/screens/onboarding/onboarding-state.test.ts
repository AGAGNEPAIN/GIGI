import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  EUR,
  balanceAt,
  curve,
  dailyRate,
  lowPoint,
  validateBudgetData,
  type BudgetData,
} from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import {
  EXTRA_STEPS,
  MAIN_STEPS,
  STEP_ORDER,
  isExtraStep,
  TOTAL_STEPS,
  buildBudget,
  firstIncompleteStep,
  initialState,
  isImportDraft,
  mergeImportedItems,
  okAmount,
  skipStep,
  stateFromDraft,
  latestEarlierDay,
  mainIncome,
  nextAnnualDate,
  nextStep,
  previousStep,
  removeCharge,
  sanitizeState,
  sanitizeStep,
  setEnd,
  setShare,
  shareableItems,
  stateFromBudget,
  stepNumber,
  stepPath,
  upsertAnnual,
  upsertCharge,
  upsertIncome,
  upsertVariable,
  validateStep,
  withNewId,
  fixedPerMonth,
  incomePerMonth,
  variablePerMonth,
  type OnboardingState,
} from '../../../../src/ui/screens/onboarding/onboarding-state';

const TODAY = '2026-11-28';

/** The brief section 6 data set, typed as an onboarding run on 15 November 2026. */
function briefState(): OnboardingState {
  let s = initialState('fr-FR');
  s = { ...s, balance: 120000 };
  s = upsertIncome(s, {
    id: 'salary',
    label: 'Salaire',
    amount: 240000,
    day: 28,
    periodicity: 'monthly',
    type: 'base',
  });
  const fixed: [string, string, string, number, number][] = [
    ['rent', 'Loyer ou crédit', 'Logement', 800, 5],
    ['power', 'Électricité', 'Énergie', 90, 10],
    ['internet', 'Internet', 'Télécom', 30, 12],
    ['car', 'Assurance auto', 'Assurances', 40, 15],
    ['subs', 'Abonnements', 'Abonnements', 25, 20],
  ];
  for (const [id, label, category, euros, day] of fixed)
    s = upsertCharge(s, { id, label, category, amount: euros * 100, day, periodicity: 'monthly' });
  s = upsertVariable(s, { id: 'groceries', label: 'Courses', category: 'Courses', amount: 25000 });
  s = upsertVariable(s, { id: 'fuel', label: 'Carburant', category: 'Transport', amount: 6000 });
  return s;
}

describe('steps', () => {
  it('has 5 numbered steps, shown out of 6, after one welcome screen', () => {
    expect(STEP_ORDER).toHaveLength(16);
    expect(MAIN_STEPS).toEqual([
      'intro-1',
      'balance',
      'income',
      'fixed-charges',
      'provision',
      'review',
    ]);
    expect(TOTAL_STEPS).toBe(6);
    expect(stepNumber('intro-1')).toBeUndefined();
    expect(stepNumber('balance')).toBe(1);
    expect(stepNumber('fixed-charges')).toBe(3);
    expect(stepNumber('provision')).toBe(4);
    expect(stepNumber('review')).toBe(5);
    for (const s of EXTRA_STEPS) expect(stepNumber(s)).toBeUndefined();
  });
  it('gives the route of every step', () => {
    expect(stepPath('intro-2')).toBe('/onboarding/intro/2');
    expect(stepPath('month-start')).toBe('/onboarding/month-start');
    expect(stepPath('review')).toBe('/onboarding/review');
  });
  it('walks forward and back through the funnel', () => {
    expect(nextStep('intro-1')).toBe('balance');
    expect(nextStep('fixed-charges')).toBe('provision');
    expect(previousStep('balance')).toBe('intro-1');
    expect(nextStep('review')).toBeUndefined();
    expect(previousStep('intro-1')).toBeUndefined();
    for (const s of MAIN_STEPS) {
      const n = nextStep(s);
      if (n) expect(previousStep(n)).toBe(s);
    }
  });
  it('an annex leads back to the review in both directions', () => {
    for (const s of EXTRA_STEPS) {
      expect(nextStep(s)).toBe('review');
      expect(previousStep(s)).toBe('review');
      expect(isExtraStep(s)).toBe(true);
    }
  });
  it('reads an unknown stored step as the first numbered step', () => {
    expect(sanitizeStep('nope')).toBe('balance');
    expect(sanitizeStep(undefined)).toBe('balance');
    expect(sanitizeStep('review')).toBe('review');
    expect(sanitizeStep('provision')).toBe('provision');
  });
  it('a draft saved on a retired step resumes on the funnel step that followed it', () => {
    const expected: Record<string, string> = {
      language: 'balance',
      lock: 'balance',
      'month-start': 'fixed-charges',
      variable: 'provision',
      loans: 'provision',
      annual: 'provision',
      sharing: 'provision',
      reminder: 'review',
      'intro-2': 'balance',
      'intro-3': 'balance',
    };
    for (const [from, to] of Object.entries(expected)) expect(sanitizeStep(from)).toBe(to);
  });
  it('skipping "Vie courante" removes both the earlier balance and the envelope', () => {
    const s = {
      ...initialState(),
      earlier: { amount: 1, date: '2026-10-01' },
      livingMonthly: 50000,
    };
    const next = skipStep(s, 'provision', '2026-11-28');
    expect(next.earlier).toBeNull();
    expect(next.livingMonthly).toBeUndefined();
  });
});

describe('initial values', () => {
  it('proposes language, currency and number format from the locale', () => {
    expect(initialState('fr-FR')).toMatchObject({
      language: 'fr',
      currency: EUR,
      numberFormat: 'fr-FR',
    });
    expect(initialState('en-US')).toMatchObject({
      language: 'en',
      currency: { code: 'USD', exponent: 2 },
      numberFormat: 'en-US',
    });
    expect(initialState('en-GB').currency.code).toBe('GBP');
    expect(initialState('de-CH').currency.code).toBe('CHF');
    expect(initialState('ja-JP').language).toBe('fr');
    expect(initialState('ja-JP').currency).toEqual({ code: 'JPY', exponent: 0 });
  });
  it('has no amount, no template, no default income', () => {
    const s = initialState();
    expect(s.balance).toBeNull();
    expect(s.incomes).toEqual([]);
    expect(s.charges).toEqual([]);
    expect(s.variables).toEqual([]);
    expect(s.annuals).toEqual([]);
    expect(s.earlier).toBeNull();
  });
});

describe('validation', () => {
  it('requires a balance (negative allowed, zero allowed)', () => {
    const s = initialState();
    expect(validateStep('balance', s, TODAY)).toEqual(['balance-missing']);
    expect(validateStep('balance', { ...s, balance: 0 }, TODAY)).toEqual([]);
    expect(validateStep('balance', { ...s, balance: -118450 }, TODAY)).toEqual([]);
    expect(validateStep('balance', { ...s, balance: 1.5 }, TODAY)).toEqual(['balance-missing']);
  });
  it('requires at least one valid income', () => {
    const s = initialState();
    expect(validateStep('income', s, TODAY)).toEqual(['income-missing']);
    const ok = upsertIncome(s, {
      label: 'Salaire',
      amount: 100,
      day: 28,
      periodicity: 'monthly',
      type: 'base',
    });
    expect(validateStep('income', ok, TODAY)).toEqual([]);
    expect(
      validateStep(
        'income',
        upsertIncome(ok, {
          label: 'Prime',
          amount: 0,
          day: 3,
          periodicity: 'yearly',
          type: 'bonus',
        }),
        TODAY,
      ),
    ).toEqual(['income-invalid']);
    expect(
      validateStep(
        'income',
        upsertIncome(ok, {
          label: 'Prime',
          amount: 5,
          day: 32,
          periodicity: 'yearly',
          type: 'bonus',
        }),
        TODAY,
      ),
    ).toEqual(['income-invalid']);
  });
  it('lets the user start the month on their salary day only when there is an income', () => {
    const s = { ...initialState(), monthStart: { mode: 'salary' as const, day: 28 } };
    expect(validateStep('month-start', s, TODAY)).toEqual(['month-start-no-income']);
    expect(validateStep('month-start', briefState(), TODAY)).toEqual([]);
  });
  it('accepts no fixed charge (a warning shows at the review) but refuses a broken one', () => {
    expect(validateStep('fixed-charges', initialState(), TODAY)).toEqual([]);
    const bad = upsertCharge(initialState(), {
      label: 'Loyer',
      category: 'c',
      amount: 0,
      day: 5,
      periodicity: 'monthly',
    });
    expect(validateStep('fixed-charges', bad, TODAY)).toEqual(['charge-invalid']);
  });
  it('refuses an end date before this month', () => {
    const s = briefState();
    const id = s.charges[0]!.id;
    expect(validateStep('loans', setEnd(s, id, '2028-03-31'), TODAY)).toEqual([]);
    expect(validateStep('loans', setEnd(s, id, '2026-11-30'), TODAY)).toEqual([]);
    expect(validateStep('loans', setEnd(s, id, '2026-10-31'), TODAY)).toEqual(['end-in-past']);
  });
  it('checks annual expenses: month, day, installments', () => {
    const base = { label: 'Taxe', category: 'c', amount: 60000, month: 9, day: 15, spread: null };
    const s = initialState();
    expect(validateStep('annual', upsertAnnual(s, base), TODAY)).toEqual([]);
    expect(validateStep('annual', upsertAnnual(s, { ...base, spread: 10 }), TODAY)).toEqual([]);
    expect(validateStep('annual', upsertAnnual(s, { ...base, spread: 1 }), TODAY)).toEqual([
      'annual-invalid',
    ]);
    expect(validateStep('annual', upsertAnnual(s, { ...base, month: 13 }), TODAY)).toEqual([
      'annual-invalid',
    ]);
  });
  it('needs a person name when charges are shared', () => {
    let s = briefState();
    s = { ...s, sharing: { ...s.sharing, enabled: true } };
    expect(validateStep('sharing', s, TODAY)).toEqual([]);
    s = setShare(s, 'rent', 5000);
    expect(validateStep('sharing', s, TODAY)).toEqual(['share-person-missing']);
    s = { ...s, sharing: { ...s.sharing, person: 'Alex' } };
    expect(validateStep('sharing', s, TODAY)).toEqual([]);
    expect(validateStep('sharing', setShare(s, 'rent', 0), TODAY)).toEqual(['share-rate-invalid']);
  });
  it('wants the earlier balance at least 30 days and one month back', () => {
    expect(latestEarlierDay('2026-11-28')).toBe('2026-10-28');
    expect(latestEarlierDay('2026-03-31')).toBe('2026-02-28');
    expect(latestEarlierDay('2026-03-01')).toBe('2026-01-30');
    const s = briefState();
    const at = (date: string) => ({ ...s, earlier: { amount: 100000, date } });
    expect(validateStep('provision', at('2026-10-28'), TODAY)).toEqual([]);
    expect(validateStep('provision', at('2026-10-29'), TODAY)).toEqual(['earlier-too-recent']);
    expect(validateStep('provision', { ...s, earlier: null }, TODAY)).toEqual([]);
    expect(
      validateStep('provision', { ...s, earlier: { amount: 0.5, date: '2026-09-01' } }, TODAY),
    ).toEqual(['earlier-amount-invalid']);
  });
  it('checks the reminder day only when the reminder is on', () => {
    const s = initialState();
    expect(validateStep('reminder', { ...s, reminder: { enabled: true, day: 40 } }, TODAY)).toEqual(
      ['reminder-day-invalid'],
    );
    expect(
      validateStep('reminder', { ...s, reminder: { enabled: false, day: 40 } }, TODAY),
    ).toEqual([]);
  });
  it('finds the first incomplete step', () => {
    expect(firstIncompleteStep(initialState(), TODAY)).toBe('balance');
    expect(firstIncompleteStep(briefState(), TODAY)).toBeUndefined();
    const noIncome = { ...briefState(), incomes: [] };
    expect(firstIncompleteStep(noIncome, TODAY)).toBe('income');
  });
});

describe('entries', () => {
  it('gives each new entry a unique id and keeps an edited entry in place', () => {
    let s = initialState();
    s = upsertIncome(s, { label: 'A', amount: 1, day: 1, periodicity: 'monthly', type: 'base' });
    s = upsertCharge(s, { label: 'B', category: 'c', amount: 1, day: 1, periodicity: 'monthly' });
    s = upsertVariable(s, { label: 'C', category: 'c', amount: 1 });
    s = upsertAnnual(s, { label: 'D', category: 'c', amount: 1, month: 1, day: 1, spread: null });
    const ids = [s.incomes[0]!.id, s.charges[0]!.id, s.variables[0]!.id, s.annuals[0]!.id];
    expect(new Set(ids).size).toBe(4);
    const id = s.charges[0]!.id;
    s = upsertCharge(s, {
      id,
      label: 'B2',
      category: 'c',
      amount: 2,
      day: 2,
      periodicity: 'yearly',
    });
    expect(s.charges).toHaveLength(1);
    expect(s.charges[0]).toMatchObject({ id, label: 'B2', amount: 2 });
  });
  it('never reuses a reserved id', () => {
    const s = { ...initialState(), reservedIds: ['onb-1', 'onb-2'] };
    expect(withNewId(s).id).toBe('onb-3');
  });
  it('forgets the shares and the end date of a removed charge', () => {
    let s = briefState();
    s = { ...s, sharing: { ...s.sharing, enabled: true, person: 'Alex' } };
    s = setShare(setEnd(s, 'rent', '2028-01-31'), 'rent', 5000);
    s = removeCharge(s, 'rent');
    expect(s.ends).toEqual({});
    expect(s.sharing.shares).toEqual([]);
  });
  it('lists what can be shared and totals the monthly amounts', () => {
    const s = briefState();
    expect(shareableItems(s).map((i) => i.id)).toEqual([
      'rent',
      'power',
      'internet',
      'car',
      'subs',
      'groceries',
      'fuel',
    ]);
    expect(fixedPerMonth(s)).toBe(98500);
    expect(variablePerMonth(s)).toBe(31000);
    expect(incomePerMonth(s)).toBe(240000);
    expect(mainIncome(s)?.id).toBe('salary');
    const withYearly = upsertCharge(s, {
      label: 'Assurance',
      category: 'c',
      amount: 120000,
      day: 1,
      periodicity: 'yearly',
    });
    expect(fixedPerMonth(withYearly)).toBe(98500 + 10000);
  });
  it('dates an annual expense at its next occurrence', () => {
    expect(nextAnnualDate('2026-11-28', 9, 15)).toBe('2027-09-15');
    expect(nextAnnualDate('2026-11-28', 12, 15)).toBe('2026-12-15');
    expect(nextAnnualDate('2026-11-28', 11, 28)).toBe('2027-11-28');
    expect(nextAnnualDate('2026-11-28', 2, 31)).toBe('2027-02-28');
  });
});

describe('buildBudget', () => {
  it('turns the brief answers into the fictional budget', () => {
    const state = {
      ...briefState(),
      earlier: { amount: fictionalBudget().checkpoints[0]!.amount, date: '2026-10-15' },
    };
    expect(firstIncompleteStep(state, '2026-11-15')).toBeUndefined();
    const built = buildBudget({ ...state, monthStart: { mode: 'first', day: 1 } }, '2026-11-15');
    const fiction = fictionalBudget();
    expect(validateBudgetData(built)).toEqual([]);
    expect(built.checkpoints.map((c) => [c.date, c.amount]).sort()).toEqual(
      fiction.checkpoints.map((c) => [c.date, c.amount]).sort(),
    );
    expect(dailyRate(built).rate).toBe(3300);
    expect(dailyRate(built).rate).toBe(dailyRate(fiction).rate);
    expect(balanceAt(built, '2026-12-31')).toBe(balanceAt(fiction, '2026-12-31'));
    const low = lowPoint(curve(built, 12));
    expect(low).toEqual(lowPoint(curve(fiction, 12)));
    expect(built.budget).toMatchObject({
      currency: EUR,
      periodStartDay: 1,
      minBalance: 0,
      overdraft: 0,
    });
  });
  it('makes the first checkpoint the balance today, and a second one from the earlier balance', () => {
    const s = { ...briefState(), balance: -5000, earlier: { amount: 90000, date: '2026-10-01' } };
    const d = buildBudget(s, TODAY);
    expect(d.checkpoints).toEqual([
      { id: 'cp-start', date: TODAY, amount: -5000 },
      { id: 'cp-earlier', date: '2026-10-01', amount: 90000 },
    ]);
    // The month starts on the 28th: the earlier balance (1 Oct) is in the period labelled 2026-10 (29 Sep to 27 Oct).
    expect(d.budget.startMonth).toBe('2026-10');
    expect(d.items.every((i) => i.start === '2026-09-28')).toBe(true);
  });
  it('ignores an earlier balance that is too recent', () => {
    const s = { ...briefState(), earlier: { amount: 90000, date: '2026-11-20' } };
    const d = buildBudget(s, TODAY);
    expect(d.checkpoints).toHaveLength(1);
    // Today (28 Nov) opens the period labelled 2026-12 when the month starts on the 28th.
    expect(d.budget.startMonth).toBe('2026-12');
  });
  it('starts the month on the salary day when asked', () => {
    const s = { ...briefState(), monthStart: { mode: 'salary' as const, day: 28 } };
    expect(buildBudget(s, TODAY).budget.periodStartDay).toBe(28);
    expect(
      buildBudget({ ...briefState(), monthStart: { mode: 'first', day: 1 } }, TODAY).budget
        .periodStartDay,
    ).toBe(1);
  });
  it('gives variable items no day and fixed items their day', () => {
    const d = buildBudget(briefState(), TODAY);
    const groceries = d.items.find((i) => i.id === 'groceries')!;
    expect(groceries.type).toBe('variable');
    expect(groceries.dayOfMonth).toBeUndefined();
    expect(d.items.find((i) => i.id === 'rent')).toMatchObject({
      type: 'recurring',
      dayOfMonth: 5,
      periodicity: 'monthly',
    });
  });
  it('gives a loan its end date', () => {
    const s = setEnd(briefState(), 'subs', '2027-08-31');
    const d = buildBudget(s, TODAY);
    expect(d.items.find((i) => i.id === 'subs')!.end).toBe('2027-08-31');
    expect(d.items.find((i) => i.id === 'rent')!.end).toBeUndefined();
    expect(validateBudgetData(d)).toEqual([]);
  });
  it('turns annual expenses into one-off or spread items', () => {
    let s = briefState();
    s = upsertAnnual(s, {
      label: 'Taxe',
      category: 'Annuel',
      amount: 60000,
      month: 9,
      day: 15,
      spread: 10,
    });
    s = upsertAnnual(s, {
      label: 'Travaux',
      category: 'Annuel',
      amount: 90000,
      month: 12,
      day: 3,
      spread: null,
    });
    const d = buildBudget(s, TODAY);
    const spread = d.items.find((i) => i.label === 'Taxe')!;
    expect(spread).toMatchObject({
      type: 'one-off',
      start: '2027-09-15',
      spread: { installments: 10 },
      dayOfMonth: 15,
    });
    const once = d.items.find((i) => i.label === 'Travaux')!;
    expect(once).toMatchObject({ type: 'one-off', periodicity: 'one-off', start: '2026-12-03' });
    expect(once.spread).toBeUndefined();
    expect(validateBudgetData(d)).toEqual([]);
  });
  it('shares items with the other persons share as rateBp', () => {
    let s = briefState();
    s = { ...s, sharing: { enabled: true, person: ' Alex ', shares: [] } };
    s = setShare(setShare(s, 'rent', 5000), 'groceries', 6000);
    const d = buildBudget(s, TODAY);
    expect(d.items.find((i) => i.id === 'rent')!.sharing).toEqual({
      person: 'Alex',
      rateBp: 5000,
      start: '2026-11-28',
    });
    expect(d.items.find((i) => i.id === 'groceries')!.sharing!.rateBp).toBe(6000);
    expect(d.items.find((i) => i.id === 'power')!.sharing).toBeUndefined();
    expect(validateBudgetData(d)).toEqual([]);
  });
  it('ignores shares when sharing is switched off', () => {
    let s = setShare(briefState(), 'rent', 5000);
    s = { ...s, sharing: { ...s.sharing, enabled: false, person: 'Alex' } };
    expect(buildBudget(s, TODAY).items.every((i) => !i.sharing)).toBe(true);
  });
  it('uses the chosen currency', () => {
    const s = { ...briefState(), currency: { code: 'JPY', exponent: 0 } };
    expect(buildBudget(s, TODAY).budget.currency).toEqual({ code: 'JPY', exponent: 0 });
  });
  it('is accepted by the validator even from a bare state', () => {
    expect(validateBudgetData(buildBudget({ ...initialState(), balance: 0 }, TODAY))).toEqual([]);
  });
});

describe('properties', () => {
  const amount = fc.integer({ min: 1, max: 5_000_000 });
  const day = fc.integer({ min: 1, max: 31 });
  const periodicity = fc.constantFrom('monthly', 'quarterly', 'yearly' as const);
  const todayArb = fc
    .tuple(
      fc.integer({ min: 2024, max: 2030 }),
      fc.integer({ min: 1, max: 12 }),
      fc.integer({ min: 1, max: 28 }),
    )
    .map(([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  const stateArb = fc
    .record({
      balance: fc.integer({ min: -10_000_000, max: 10_000_000 }),
      incomes: fc.array(
        fc.record({ amount, day, periodicity, type: fc.constantFrom('base', 'bonus' as const) }),
        {
          minLength: 1,
          maxLength: 3,
        },
      ),
      charges: fc.array(fc.record({ amount, day, periodicity }), { maxLength: 6 }),
      variables: fc.array(amount, { maxLength: 4 }),
      annuals: fc.array(
        fc.record({
          amount,
          month: fc.integer({ min: 1, max: 12 }),
          day,
          spread: fc.option(fc.integer({ min: 2, max: 24 }), { nil: null }),
        }),
        { maxLength: 3 },
      ),
      salaryStart: fc.boolean(),
      endMonths: fc.array(fc.integer({ min: 0, max: 40 }), { maxLength: 6 }),
      share: fc.boolean(),
      earlierDaysBack: fc.option(fc.integer({ min: 0, max: 200 }), { nil: null }),
      earlierAmount: fc.integer({ min: -10_000_000, max: 10_000_000 }),
    })
    .map((r) => {
      let s = initialState();
      s = { ...s, balance: r.balance };
      r.incomes.forEach((e, i) => {
        s = upsertIncome(s, { label: `Revenu ${i}`, ...e });
      });
      r.charges.forEach((e, i) => {
        s = upsertCharge(s, { label: `Charge ${i}`, category: 'Cat', ...e });
      });
      r.variables.forEach((a, i) => {
        s = upsertVariable(s, { label: `Env ${i}`, category: 'Cat', amount: a });
      });
      r.annuals.forEach((e, i) => {
        s = upsertAnnual(s, { label: `Annuel ${i}`, category: 'Cat', ...e });
      });
      s = {
        ...s,
        monthStart: r.salaryStart ? { mode: 'salary', day: s.incomes[0]!.day } : s.monthStart,
      };
      return { s, r };
    });

  it('any state that passes the validation builds data the validator accepts', () => {
    fc.assert(
      fc.property(stateArb, todayArb, ({ s, r }, today) => {
        let st = s;
        // Ends: this month or later.
        st.charges.forEach((c, i) => {
          const m = r.endMonths[i];
          if (m !== undefined) {
            const y =
              Number(today.slice(0, 4)) + Math.floor((Number(today.slice(5, 7)) - 1 + m) / 12);
            const mm = ((Number(today.slice(5, 7)) - 1 + m) % 12) + 1;
            st = setEnd(st, c.id, `${y}-${String(mm).padStart(2, '0')}-28`);
          }
        });
        if (r.share) {
          st = { ...st, sharing: { enabled: true, person: 'Alex', shares: [] } };
          for (const it of shareableItems(st)) st = setShare(st, it.id, 5000);
        }
        if (r.earlierDaysBack !== null) {
          const [y, m, d] = today.split('-').map(Number);
          const back = new Date(Date.UTC(y!, m! - 1, d! - 31 - r.earlierDaysBack));
          st = {
            ...st,
            earlier: { amount: r.earlierAmount, date: back.toISOString().slice(0, 10) },
          };
        }
        fc.pre(firstIncompleteStep(st, today) === undefined);
        const data: BudgetData = buildBudget(st, today);
        expect(validateBudgetData(data)).toEqual([]);
        expect(data.checkpoints[0]!.amount).toBe(st.balance);
        // The projection runs without error.
        expect(curve(data, 12).length).toBeGreaterThan(0);
      }),
      { numRuns: 150 },
    );
  });

  it('a state read back from a budget builds the same recurring items', () => {
    fc.assert(
      fc.property(stateArb, ({ s }) => {
        const first = buildBudget({ ...s, balance: 1000 }, TODAY);
        const back = stateFromBudget(first, { language: 'fr', lockEnabled: false });
        const second = buildBudget({ ...back, balance: 1000 }, TODAY, first);
        expect(validateBudgetData(second)).toEqual([]);
        expect(
          second.items
            .filter((i) => i.type !== 'one-off')
            .map((i) => i.id)
            .sort(),
        ).toEqual(
          first.items
            .filter((i) => i.type !== 'one-off')
            .map((i) => i.id)
            .sort(),
        );
      }),
      { numRuns: 60 },
    );
  });
});

describe('redoing the configuration keeps the data', () => {
  const settings = { language: 'fr', lockEnabled: false };
  it('reads the managed answers back from a budget', () => {
    const fiction = fictionalBudget();
    const s = stateFromBudget(fiction, settings);
    expect(s.incomes.map((i) => i.id)).toEqual(['salary']);
    expect(s.charges.map((c) => c.id)).toEqual(['rent', 'power', 'internet', 'car', 'subs']);
    expect(s.variables.map((c) => c.id)).toEqual(['groceries', 'fuel']);
    expect(s.balance).toBeNull();
    expect(s.currency).toEqual(EUR);
    expect(s.monthStart).toEqual({ mode: 'first', day: 28 });
  });
  it('keeps checkpoints, history, closed months, events and unmanaged items', () => {
    const fiction = fictionalBudget();
    const extra: BudgetData = {
      ...fiction,
      items: [
        ...fiction.items,
        {
          id: 'savings',
          label: 'Livret',
          category: 'Épargne',
          type: 'savings',
          periodicity: 'monthly',
          dayOfMonth: 2,
          start: '2026-01-01',
          versions: [{ effectiveFrom: '2026-01-01', amount: 5000 }],
        },
      ],
      events: [
        {
          id: 'ev',
          name: 'Voyage',
          date: '2026-12-01',
          activates: ['subs', 'savings'],
          stops: ['fuel'],
        },
      ],
      actuals: [{ itemId: 'power', month: '2026-10', amount: 9500 }],
    };
    let s = stateFromBudget(extra, settings);
    s = { ...s, balance: 150000 };
    // The user changes the rent and removes the subscriptions.
    s = { ...s, charges: s.charges.map((c) => (c.id === 'rent' ? { ...c, amount: 85000 } : c)) };
    s = removeCharge(s, 'subs');
    const d = buildBudget(s, TODAY, extra);
    expect(validateBudgetData(d)).toEqual([]);
    // Nothing is erased.
    expect(d.checkpoints.map((c) => c.id)).toEqual(['cp-oct', 'cp-nov', 'cp-start']);
    expect(d.checkpoints.at(-1)).toEqual({ id: 'cp-start', date: TODAY, amount: 150000 });
    expect(d.items.find((i) => i.id === 'savings')).toBeDefined();
    expect(d.actuals).toHaveLength(1);
    // A changed amount adds a version, the start is kept.
    const rent = d.items.find((i) => i.id === 'rent')!;
    expect(rent.start).toBe('2026-01-01');
    expect(rent.versions).toEqual([
      { effectiveFrom: '2026-01-01', amount: 80000 },
      { effectiveFrom: TODAY, amount: 85000 },
    ]);
    expect(d.items.find((i) => i.id === 'power')!.versions).toHaveLength(1);
    // The removed item disappears from the events.
    expect(d.items.find((i) => i.id === 'subs')).toBeUndefined();
    expect(d.events[0]!.activates).toEqual(['savings']);
    expect(d.events[0]!.stops).toEqual(['fuel']);
    expect(d.budget.startMonth).toBe('2026-01');
  });
  it('keeps the currency of the existing budget', () => {
    const fiction = fictionalBudget();
    const s = {
      ...stateFromBudget(fiction, settings),
      balance: 1,
      currency: { code: 'USD', exponent: 2 },
    };
    expect(buildBudget(s, TODAY, fiction).budget.currency).toEqual(EUR);
  });
  it('replaces a checkpoint dated the same day', () => {
    const fiction = fictionalBudget();
    const s = { ...stateFromBudget(fiction, settings), balance: 777 };
    const d = buildBudget(s, '2026-11-15', fiction);
    expect(d.checkpoints.filter((c) => c.date === '2026-11-15')).toEqual([
      { id: 'cp-start', date: '2026-11-15', amount: 777 },
    ]);
  });
});

describe('draft reading', () => {
  it('reads a stored state', () => {
    const s = briefState();
    expect(sanitizeState(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  it('falls back to proposed values on damaged data', () => {
    expect(sanitizeState(undefined)).toEqual(initialState());
    expect(sanitizeState('x')).toEqual(initialState());
    const s = sanitizeState({
      language: 'zz',
      balance: 'lots',
      incomes: [{ label: 3 }, 'nope'],
      currency: { code: 'XXX' },
      earlier: { amount: 1, date: 'yesterday' },
      ends: { a: 'soon', b: '2027-01-31' },
    });
    expect(s.language).toBe('fr');
    expect(s.balance).toBeNull();
    expect(s.incomes).toHaveLength(1);
    expect(s.currency).toEqual(EUR);
    expect(s.earlier).toBeNull();
    expect(s.ends).toEqual({ b: '2027-01-31' });
  });
});

const importItem = (n: number, amount = 1234) => ({
  id: `imported-${n}`,
  label: `Imported ${n}`,
  category: 'imported',
  type: 'recurring',
  periodicity: 'monthly',
  start: '2026-11-01',
  versions: [{ effectiveFrom: '2026-11-01', amount }],
});
const importDraft = (n = 2) => ({
  step: 'import',
  state: {
    items: Array.from({ length: n }, (_, i) => importItem(i + 1)),
    needsDay: Array.from({ length: n }, (_, i) => `imported-${i + 1}`),
  },
});

describe('import draft', () => {
  it('opens at the fixed charges', () => {
    expect(sanitizeStep('import')).toBe('fixed-charges');
    expect(isImportDraft(importDraft())).toBe(true);
    expect(isImportDraft({ step: 'income' })).toBe(false);
  });
  it('turns each imported item into a charge whose day is missing', () => {
    const s = stateFromDraft(importDraft(), 'fr-FR');
    expect(s.charges).toEqual([
      {
        id: 'imported-1',
        label: 'Imported 1',
        category: 'imported',
        amount: 1234,
        day: 1,
        periodicity: 'monthly',
        needsDay: true,
      },
      expect.objectContaining({ id: 'imported-2', needsDay: true }),
    ]);
  });
  it('requires a day for each flagged charge, then accepts it', () => {
    let s = stateFromDraft(importDraft(), 'fr-FR');
    expect(validateStep('fixed-charges', s, TODAY)).toEqual(['charge-day-missing']);
    expect(firstIncompleteStep(s, TODAY)).toBe('balance');
    s = upsertCharge(s, { ...s.charges[0]!, day: 7, needsDay: undefined });
    s = upsertCharge(s, { ...s.charges[1]!, day: 9, needsDay: undefined });
    expect(validateStep('fixed-charges', s, TODAY)).toEqual([]);
  });
  it('keeps the existing answers and replaces an earlier import', () => {
    let s = { ...briefState() };
    s = mergeImportedItems(s, importDraft(2).state);
    expect(s.balance).toBe(120000);
    expect(s.charges.filter((c) => c.category === 'imported')).toHaveLength(2);
    s = mergeImportedItems(s, importDraft(1).state);
    expect(s.charges.filter((c) => c.id.startsWith('imported-'))).toHaveLength(1);
    expect(s.charges.find((c) => c.id === 'rent')).toBeDefined();
  });
  it('keeps answers carried by the draft state itself', () => {
    const s = stateFromDraft(
      { step: 'import', state: { ...briefState(), ...importDraft(1).state } },
      'fr-FR',
    );
    expect(s.balance).toBe(120000);
    expect(s.charges.some((c) => c.id === 'imported-1' && c.needsDay)).toBe(true);
  });
  it('ignores damaged items', () => {
    const s = mergeImportedItems(initialState(), { items: [null, { id: 3 }, 'x'], needsDay: 4 });
    expect(s.charges).toEqual([]);
  });
  it('keeps the imported category in the budget', () => {
    let s = briefState();
    s = mergeImportedItems(s, importDraft(1).state);
    s = upsertCharge(s, {
      ...s.charges.find((c) => c.id === 'imported-1')!,
      day: 3,
      needsDay: undefined,
    });
    const d = buildBudget(s, TODAY);
    expect(d.items.find((i) => i.id === 'imported-1')).toMatchObject({
      category: 'imported',
      dayOfMonth: 3,
    });
    expect(validateBudgetData(d)).toEqual([]);
  });
  it('reads back the flag from a stored draft', () => {
    const s = stateFromDraft(importDraft(1), 'fr-FR');
    expect(sanitizeState(JSON.parse(JSON.stringify(s))).charges[0]!.needsDay).toBe(true);
  });
});

describe('skipping a step', () => {
  it('discards a partial earlier balance', () => {
    const s = skipStep(
      { ...briefState(), earlier: { amount: 5, date: '2026-11-27' } },
      'provision',
      TODAY,
    );
    expect(s.earlier).toBeNull();
    expect(firstIncompleteStep(s, TODAY)).toBeUndefined();
  });
  it('discards the sharing answers, even incomplete ones', () => {
    let s = setShare(briefState(), 'rent', 5000);
    s = { ...s, sharing: { ...s.sharing, enabled: true, person: '' } };
    expect(validateStep('sharing', s, TODAY)).toEqual(['share-person-missing']);
    s = skipStep(s, 'sharing', TODAY);
    expect(s.sharing).toMatchObject({ enabled: false, shares: [] });
    expect(validateStep('sharing', s, TODAY)).toEqual([]);
  });
  it('drops invalid annual expenses, envelopes and end dates', () => {
    let s = briefState();
    s = upsertAnnual(s, {
      id: 'bad',
      label: '',
      category: 'x',
      amount: 0,
      month: 1,
      day: 1,
      spread: null,
    });
    s = upsertVariable(s, { id: 'badv', label: 'x', category: 'x', amount: -1 });
    s = setEnd(s, 'rent', '2020-01-31');
    expect(skipStep(s, 'annual', TODAY).annuals).toEqual([]);
    expect(skipStep(s, 'variable', TODAY).variables.map((v) => v.id)).not.toContain('badv');
    expect(skipStep(s, 'loans', TODAY).ends).toEqual({});
  });
  it('never creates a checkpoint from a skipped provision step', () => {
    const s = skipStep(
      { ...briefState(), earlier: { amount: 5, date: '2026-01-01' } },
      'provision',
      TODAY,
    );
    expect(buildBudget(s, TODAY).checkpoints.map((c) => c.id)).toEqual(['cp-start']);
  });
  it('turns the lock and the reminder off', () => {
    expect(skipStep(briefState(), 'lock', TODAY).lock).toBe('none');
    expect(skipStep(briefState(), 'reminder', TODAY).reminder.enabled).toBe(false);
  });
});

describe('budget details', () => {
  it('takes the month start from the main income day in salary mode', () => {
    const s = { ...briefState(), monthStart: { mode: 'salary' as const, day: 1 } };
    expect(buildBudget(s, TODAY).budget.periodStartDay).toBe(28);
    expect(
      buildBudget({ ...s, monthStart: { mode: 'first', day: 1 } }, TODAY).budget.periodStartDay,
    ).toBe(1);
  });
  it('caps amounts like the validator', () => {
    expect(okAmount(10 ** 11 - 1)).toBe(true);
    expect(okAmount(10 ** 11)).toBe(false);
    expect(okAmount(0)).toBe(false);
  });
  it('keeps no permission outcome in the reminder of the draft', () => {
    const s = sanitizeState({ reminder: { enabled: true, day: 3, permission: 'denied' } });
    expect(s.reminder).toEqual({ enabled: true, day: 3 });
  });
});

describe('simplified funnel answers', () => {
  const base = () => {
    let s = initialState('fr-FR');
    s = { ...s, balance: 100000 };
    s = upsertIncome(s, {
      label: 'Salaire',
      amount: 200000,
      day: 25,
      periodicity: 'monthly',
      type: 'base',
    });
    return s;
  };
  it('the month starts on the salary day with the toggle on, on the 1st otherwise', () => {
    const on = buildBudget({ ...base(), monthStart: { mode: 'salary', day: 25 } }, '2026-11-28');
    const off = buildBudget({ ...base(), monthStart: { mode: 'first', day: 1 } }, '2026-11-28');
    expect(on.budget.periodStartDay).toBe(25);
    expect(off.budget.periodStartDay).toBe(1);
  });
  it('a typed envelope turns the provision on; "Je ne sais pas encore" leaves none', () => {
    const typed = buildBudget({ ...base(), livingMonthly: 60000 }, '2026-11-28');
    expect(typed.budget.provisionEnabled).toBe(true);
    expect(typed.budget.untrackedMonthly).toBe(60000);
    const skipped = buildBudget(
      skipStep({ ...base(), livingMonthly: 60000 }, 'provision', '2026-11-28'),
      '2026-11-28',
    );
    expect(skipped.budget.untrackedMonthly).toBeUndefined();
  });
  it('redoing the configuration keeps variable, annual and shared items', () => {
    const d = fictionalBudget();
    const s = stateFromBudget(d, { language: 'fr', lockEnabled: false }, 'fr-FR');
    const rebuilt = buildBudget({ ...s, balance: 100000 }, '2026-11-28', d);
    for (const i of d.items) expect(rebuilt.items.some((x) => x.id === i.id)).toBe(true);
  });
});
