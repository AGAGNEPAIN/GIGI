import { describe, expect, it } from 'vitest';
import { EUR } from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { registerMessages } from '../../../../src/ui/i18n/index.svelte';
import { onboardingFr } from '../../../../src/ui/screens/onboarding/messages';
import { dayLabel, detailText, ofLabel } from '../../../../src/ui/screens/onboarding/labels';
import {
  initialState,
  setShare,
  stateFromBudget,
  upsertCharge,
  type OnboardingState,
} from '../../../../src/ui/screens/onboarding/onboarding-state';
import { sampleAnswers, partialAnswers } from '../../../../src/ui/screens/onboarding/seeds';
import {
  currencySymbol,
  doneSteps,
  endParts,
  endYears,
  monthName,
  myParts,
  periodExample,
  pickEnd,
  provisionEstimate,
  reviewSummary,
  spreadPreview,
  splitStamp,
  startDayFor,
  textToUnits,
  unitsToGroupedText,
  unitsToText,
} from '../../../../src/ui/screens/onboarding/view-model';

registerMessages('fr', onboardingFr);
const TODAY = '2026-11-28';

describe('amount text', () => {
  it('writes minor units as typed text', () => {
    expect(unitsToText(null, 2)).toBe('');
    expect(unitsToText(80000, 2)).toBe('800');
    expect(unitsToText(80050, 2)).toBe('800,50');
    expect(unitsToText(80005, 2)).toBe('800,05');
  });

  it('groups the thousands with a plain space and reads back as the same amount', () => {
    expect(unitsToGroupedText(null, 2)).toBe('');
    expect(unitsToGroupedText(80000, 2)).toBe('800');
    expect(unitsToGroupedText(120000, 2)).toBe('1 200');
    expect(unitsToGroupedText(-123456789, 2)).toBe('-1 234 567,89');
    for (const units of [0, 5, 100050, 123456700, -300000]) {
      expect(textToUnits(unitsToGroupedText(units, 2), 2)).toBe(units);
    }
    expect(unitsToText(5, 2)).toBe('0,05');
    expect(unitsToText(-118450, 2)).toBe('-1184,50');
    expect(unitsToText(0, 2)).toBe('0');
    expect(unitsToText(1200, 0)).toBe('1200');
  });
  it('reads typed text back, with grouping and either separator', () => {
    expect(textToUnits('800', 2)).toBe(80000);
    expect(textToUnits('1 200', 2)).toBe(120000);
    expect(textToUnits('1 200,5', 2)).toBe(120050);
    expect(textToUnits('-1184,50', 2)).toBe(-118450);
    expect(textToUnits('12,', 2)).toBe(1200);
    expect(textToUnits('', 2)).toBeUndefined();
    expect(textToUnits('-', 2)).toBeUndefined();
    expect(textToUnits('abc', 2)).toBeUndefined();
    expect(textToUnits('1200', 0)).toBe(1200);
  });
  it('round trips', () => {
    for (const n of [0, 1, 99, 100, 123456, -5, -100000, 99999999])
      expect(textToUnits(unitsToText(n, 2), 2)).toBe(n);
  });
  it('gives the currency symbol and month names', () => {
    expect(currencySymbol(EUR, 'fr-FR')).toBe('€');
    expect(currencySymbol({ code: 'USD', exponent: 2 }, 'en-US')).toBe('$');
    expect(monthName('2026-12', 'fr-FR')).toBe('Décembre');
  });
});

describe('budget month example', () => {
  it('names the period after the month it ends in', () => {
    const p = periodExample(28, TODAY);
    expect(p).toMatchObject({ from: '2026-11-28', to: '2026-12-27', month: '2026-12' });
    expect(periodExample(1, TODAY)).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-30',
      month: '2026-11',
    });
  });
  it('looks back to the previous start when the day has not come yet', () => {
    expect(periodExample(28, '2026-12-10')).toMatchObject({ from: '2026-11-28', to: '2026-12-27' });
    expect(periodExample(5, '2026-12-03')).toMatchObject({ from: '2026-11-05', to: '2026-12-04' });
    expect(periodExample(31, '2026-03-05')).toMatchObject({ from: '2026-02-28', to: '2026-03-30' });
  });
  it('tells how much of the period is behind', () => {
    expect(periodExample(1, '2026-11-15').elapsed).toBeCloseTo(0.5, 5);
    expect(periodExample(28, TODAY).elapsed).toBeCloseTo(1 / 30, 5);
  });
  it('proposes the salary day or the first', () => {
    expect(startDayFor('salary', 28)).toBe(28);
    expect(startDayFor('salary', undefined)).toBe(1);
    expect(startDayFor('first', 28)).toBe(1);
  });
});

describe('end dates', () => {
  it('reads the parts of an end date', () => {
    expect(endParts('2028-03-31')).toEqual({ month: 3, year: 2028 });
    expect(endParts(undefined)).toBeUndefined();
  });
  it('ends on the last day of the picked month', () => {
    expect(pickEnd(undefined, { month: 3, year: 2028 }, TODAY)).toBe('2028-03-31');
    expect(pickEnd(undefined, { month: 2, year: 2028 }, TODAY)).toBe('2028-02-29');
    expect(pickEnd('2028-03-31', { month: 8 }, TODAY)).toBe('2028-08-31');
    expect(pickEnd('2028-03-31', { year: 2030 }, TODAY)).toBe('2030-03-31');
  });
  it('fills the missing part from today, and never ends before this month', () => {
    expect(pickEnd(undefined, { month: 12 }, TODAY)).toBe('2026-12-31');
    expect(pickEnd(undefined, { month: 3 }, TODAY)).toBe('2027-03-31');
    expect(pickEnd(undefined, { year: 2027 }, TODAY)).toBe('2027-11-30');
    expect(pickEnd(undefined, { month: 1, year: 2026 }, TODAY)).toBe('2026-11-30');
    expect(pickEnd('2028-03-31', { year: 2026 }, TODAY)).toBe('2026-11-30');
  });
  it('offers this year and the next forty', () => {
    const years = endYears(TODAY);
    expect(years[0]).toBe(2026);
    expect(years).toHaveLength(41);
  });
});

describe('provision priming', () => {
  it('has no estimate without an earlier balance', () => {
    expect(provisionEstimate(partialAnswers(), TODAY)).toEqual({ kind: 'none' });
  });
  it('estimates the untracked rate with the engine', () => {
    expect(provisionEstimate(sampleAnswers(), TODAY)).toEqual({ kind: 'ready', perDay: 3300 });
  });
  it('is unavailable while the earlier balance is too recent or there is no balance today', () => {
    const s = sampleAnswers();
    expect(
      provisionEstimate({ ...s, earlier: { amount: 100000, date: '2026-11-20' } }, TODAY),
    ).toEqual({ kind: 'unavailable' });
    expect(provisionEstimate({ ...s, balance: null }, TODAY)).toEqual({ kind: 'unavailable' });
  });
  it('never gives a negative rate', () => {
    const s = sampleAnswers();
    const est = provisionEstimate(
      { ...s, earlier: { amount: 99_000_000, date: '2026-10-01' } },
      TODAY,
    );
    expect(est.kind).toBe('ready');
    if (est.kind === 'ready') expect(est.perDay).toBeGreaterThanOrEqual(0);
  });
});

describe('spread preview', () => {
  it('splits a total over the installments, from the next occurrence', () => {
    const p = spreadPreview({ amount: 60000, month: 9, day: 15, spread: 10 }, TODAY, EUR)!;
    expect(p).toEqual({
      count: 10,
      perInstallment: 6000,
      even: true,
      firstMonth: '2027-09',
      lastMonth: '2028-06',
      total: 60000,
    });
  });
  it('says when the installments differ', () => {
    const p = spreadPreview({ amount: 60000, month: 9, day: 15, spread: 9 }, TODAY, EUR)!;
    expect(p.even).toBe(false);
    expect(p.perInstallment).toBe(6667);
  });
  it('has nothing to show for a single payment or no amount', () => {
    expect(
      spreadPreview({ amount: 60000, month: 9, day: 15, spread: null }, TODAY, EUR),
    ).toBeUndefined();
    expect(spreadPreview({ amount: 0, month: 9, day: 15, spread: 10 }, TODAY, EUR)).toBeUndefined();
  });
});

describe('sharing', () => {
  it('works out what the user pays of each shared item', () => {
    let s: OnboardingState = sampleAnswers();
    expect(myParts(s)).toEqual([
      { id: 'rent', label: 'Loyer ou crédit', amount: 40000 },
      { id: 'groceries', label: 'Courses', amount: 12500 },
    ]);
    s = setShare(s, 'groceries', 7500);
    expect(myParts(s).find((p) => p.id === 'groceries')!.amount).toBe(6250);
    s = setShare(s, 'rent', undefined);
    expect(myParts(s).map((p) => p.id)).toEqual(['groceries']);
  });
  it('keeps the odd cent for the user (prudent)', () => {
    let s = initialState();
    s = upsertCharge(s, {
      id: 'a',
      label: 'A',
      category: 'c',
      amount: 101,
      day: 1,
      periodicity: 'monthly',
    });
    s = { ...setShare(s, 'a', 5000) };
    expect(myParts(s)[0]!.amount).toBe(51);
  });
});

describe('review', () => {
  it('summarises the complete answers', () => {
    const r = reviewSummary(sampleAnswers(), TODAY);
    expect(r.balance).toBe(300000);
    expect(r.incomePerMonth).toBe(240000);
    expect(r.fixedPerMonth).toBe(98500 + 2500);
    expect(r.untrackedPerDay).toBe(3300);
    expect(r.risky.count).toBe(0);
    expect(r.checks).toEqual([]);
    expect(r.data.checkpoints).toHaveLength(2);
  });
  it('reports risky months and warnings as results', () => {
    const s = { ...sampleAnswers(), balance: 1000 };
    const r = reviewSummary(s, TODAY);
    expect(r.risky.count).toBeGreaterThan(0);
    expect(r.risky.low.balance).toBeLessThan(0);
    expect(r.checks.map((c) => c.code)).toContain('negative-projection');
  });
  it('has no untracked rate without an earlier balance', () => {
    expect(reviewSummary(partialAnswers(), TODAY).untrackedPerDay).toBeUndefined();
  });
  it('builds on the existing budget when the configuration is redone', () => {
    const fiction = fictionalBudget();
    const s = {
      ...stateFromBudget(fiction, { language: 'fr', lockEnabled: false }),
      balance: 150000,
    };
    const r = reviewSummary(s, TODAY, fiction);
    expect(r.data.checkpoints).toHaveLength(3);
    expect(r.fixedPerMonth).toBe(98500);
  });
});

describe('redoing: matching templates', () => {
  it('shows an existing item as the row of its template, once', () => {
    const data = fictionalBudget();
    const s = stateFromBudget(
      data,
      { language: 'fr', lockEnabled: false },
      'fr-FR',
      (label, kind) =>
        label === 'Loyer ou crédit' && kind === 'fixed'
          ? 'rent'
          : label === 'Courses' && kind === 'variable'
            ? 'groceries'
            : undefined,
    );
    expect(s.charges.find((c) => c.id === 'rent')!.templateId).toBe('rent');
    expect(s.charges.find((c) => c.id === 'power')!.templateId).toBeUndefined();
    expect(s.variables.find((c) => c.id === 'groceries')!.templateId).toBe('groceries');
    const twice = stateFromBudget(
      { ...data, items: [...data.items, { ...data.items[0]!, id: 'rent2' }] },
      { language: 'fr', lockEnabled: false },
      'fr-FR',
      () => 'rent',
    );
    expect(twice.charges.filter((c) => c.templateId === 'rent')).toHaveLength(1);
  });
});

describe('resume screen', () => {
  it('shows the last three data steps done before the step', () => {
    expect(doneSteps('fixed-charges')).toEqual(['balance', 'income', 'month-start']);
    expect(doneSteps('variable')).toEqual(['income', 'month-start', 'fixed-charges']);
    expect(doneSteps('balance')).toEqual([]);
    expect(doneSteps('language')).toEqual([]);
    expect(doneSteps('review')).toEqual(['sharing', 'provision', 'reminder']);
  });
  it('splits the save stamp', () => {
    expect(splitStamp('2026-11-28T21:14')).toEqual({ day: '2026-11-28', hour: '21', minute: '14' });
    expect(splitStamp('2026-11-28T09:05')).toEqual({ day: '2026-11-28', hour: '9', minute: '05' });
    expect(splitStamp('yesterday')).toBeUndefined();
  });
});

describe('labels', () => {
  it('writes days and details the way the mockups do', () => {
    expect(dayLabel(1)).toBe('1er');
    expect(dayLabel(28)).toBe('28');
    expect(detailText('800 €', 5, 'monthly')).toBe('800 € · le 5');
    expect(detailText('1 200 €', 1, 'yearly')).toBe('1 200 € · le 1er · annuel');
    expect(detailText('90 €', 10, 'quarterly')).toBe('90 € · le 10 · trimestriel');
  });
  it('elides "de" before a vowel', () => {
    expect(ofLabel('Loyer ou crédit')).toBe('de loyer ou crédit');
    expect(ofLabel('Électricité')).toBe('d’électricité');
    expect(ofLabel('Habitation')).toBe('d’habitation');
  });
});

describe('shared annual items and locale', () => {
  it('lists the part of a shared annual expense', () => {
    let s = initialState();
    s = {
      ...s,
      annuals: [
        { id: 'tax', label: 'Taxe', category: 'x', amount: 10001, month: 5, day: 1, spread: null },
      ],
    };
    s = setShare(s, 'tax', 5000);
    expect(myParts(s)).toEqual([{ id: 'tax', label: 'Taxe', amount: 5001 }]);
  });
  it('names months in the requested locale', () => {
    expect(monthName('2026-12', 'en-US')).toBe('December');
    expect(monthName('2026-12', 'fr-FR')).toBe('Décembre');
  });
});
