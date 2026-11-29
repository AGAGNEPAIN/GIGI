import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { validateBudgetData, type Income } from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { transferSettingsSeed } from '../../../../src/ui/screens/transfer-settings/seeds';
import {
  buildIncome,
  cadenceOf,
  historyLines,
  incomeAmountAlert,
  incomeFormValues,
  incomeHistory,
  incomeList,
  monthName,
  newIncomeId,
  validateIncomeForm,
  withPeriodicity,
  withType,
} from '../../../../src/ui/screens/transfer-settings/incomes/income-model';

const TODAY = '2026-11-28';
const salary: Income = {
  id: 'salary',
  label: 'Salaire',
  type: 'base',
  periodicity: 'monthly',
  dayOfMonth: 28,
  start: '2024-01-01',
  versions: [
    { effectiveFrom: '2024-01-01', amount: 225000 },
    { effectiveFrom: '2025-01-01', amount: 240000 },
  ],
};

describe('incomeAmountAlert (F3)', () => {
  const history = [240000, 240000, 240000, 240000, 240000, 240000];
  it('does not alert on the usual amount or a normal raise', () => {
    expect(incomeAmountAlert(history, 240000)).toBeUndefined();
    expect(incomeAmountAlert(history, 250000)).toBeUndefined();
    expect(incomeAmountAlert(history, 200000)).toBeUndefined();
  });
  it('alerts on a typo far above the median (extra zero) and far below it', () => {
    expect(incomeAmountAlert(history, 2400000)).toEqual({ median: 240000, direction: 'high' });
    expect(incomeAmountAlert(history, 24000)).toEqual({ median: 240000, direction: 'low' });
  });
  it('uses the median, so one odd month does not move the reference', () => {
    expect(incomeAmountAlert([240000, 240000, 3024200, 240000, 240000], 250000)).toBeUndefined();
  });
  it('stays silent without enough history, without an amount or for an amount that is not positive', () => {
    expect(incomeAmountAlert([240000], 2400000)).toBeUndefined();
    expect(incomeAmountAlert([], 2400000)).toBeUndefined();
    expect(incomeAmountAlert(history, undefined)).toBeUndefined();
    expect(incomeAmountAlert(history, 0)).toBeUndefined();
    expect(incomeAmountAlert(history, -5)).toBeUndefined();
    expect(incomeAmountAlert([0, 0, 0], 100)).toBeUndefined();
  });
  it('is at the boundary exactly twice the median: not an alert', () => {
    expect(incomeAmountAlert([100, 100], 200)).toBeUndefined();
    expect(incomeAmountAlert([100, 100], 201)).toEqual({ median: 100, direction: 'high' });
    expect(incomeAmountAlert([100, 100], 50)).toBeUndefined();
    expect(incomeAmountAlert([100, 100], 49)).toEqual({ median: 100, direction: 'low' });
  });
  it('property: an amount equal to the median is never flagged, and the alert direction follows the sign of the gap', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 1_000_000 }), { minLength: 2, maxLength: 8 }),
        fc.integer({ min: 1, max: 5_000_000 }),
        (history, amount) => {
          const sorted = [...history].sort((a, b) => a - b);
          const mid = Math.floor(sorted.length / 2);
          const med = sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
          if (Number.isInteger(med)) expect(incomeAmountAlert(history, med)).toBeUndefined();
          const a = incomeAmountAlert(history, amount);
          if (a) expect(a.direction).toBe(amount > med ? 'high' : 'low');
        },
      ),
    );
  });
});

describe('incomeHistory', () => {
  it('gives one amount per previous month of a monthly income, following its versions', () => {
    // Today is November 2026: May to October 2026, all 2 400 EUR.
    expect(incomeHistory(salary, TODAY)).toEqual(Array(6).fill(240000));
    // Early 2025: months before the raise show the old amount.
    expect(incomeHistory(salary, '2025-03-10')).toEqual([
      225000, 225000, 225000, 225000, 240000, 240000,
    ]);
  });
  it('does not look before the start of the income', () => {
    expect(
      incomeHistory(
        {
          ...salary,
          start: '2026-09-01',
          versions: [{ effectiveFrom: '2026-09-01', amount: 100 }],
        },
        TODAY,
      ),
    ).toEqual([100, 100]);
    expect(incomeHistory({ ...salary, start: '2026-11-01' }, TODAY)).toEqual([]);
  });
  it('uses the amounts of the versions for a yearly income (months say nothing)', () => {
    const bonus: Income = {
      ...salary,
      periodicity: 'yearly',
      versions: [
        { effectiveFrom: '2025-12-01', amount: 60000 },
        { effectiveFrom: '2024-12-01', amount: 50000 },
      ],
    };
    expect(incomeHistory(bonus, TODAY)).toEqual([50000, 60000]);
  });
});

describe('incomeList', () => {
  const { data } = transferSettingsSeed();
  const list = incomeList(data, TODAY);
  it('totals what is expected this month, one-offs apart', () => {
    expect(list.monthTotal).toBe(240000);
    expect(list.oneOffInMonth).toBe(0);
  });
  it('counts a one-off of the month in both totals', () => {
    const l = incomeList(data, '2026-12-01');
    expect(l.oneOffInMonth).toBe(15000);
    expect(l.monthTotal).toBe(240000 + 60000 + 15000);
  });
  it('separates recurring incomes from upcoming one-offs, with the amount in force', () => {
    expect(list.recurring.map((r) => [r.id, r.amount])).toEqual([
      ['salary', 240000],
      ['bonus', 60000],
    ]);
    expect(list.upcoming.map((r) => r.id)).toEqual(['bike']);
  });
  it('drops one-offs that are already past', () => {
    expect(incomeList(data, '2027-01-01').upcoming).toEqual([]);
  });
  it('describes when each income arrives', () => {
    expect(list.recurring[0]!.cadence).toEqual({ kind: 'monthly', day: 28 });
    expect(list.recurring[1]!.cadence).toEqual({ kind: 'yearly', month: 12, day: 15 });
    expect(list.upcoming[0]!.cadence).toEqual({ kind: 'once', date: '2026-12-05' });
    expect(cadenceOf({ ...salary, periodicity: 'quarterly' })).toEqual({
      kind: 'quarterly',
      day: 28,
    });
    expect(cadenceOf({ ...salary, periodicity: 'every-n-months', n: 4 })).toEqual({
      kind: 'every',
      n: 4,
      day: 28,
    });
  });
  it('names months in French', () => {
    expect(monthName(12)).toBe('décembre');
    expect(monthName(1)).toBe('janvier');
  });
});

describe('form values and validation', () => {
  it('starts a new income empty, with the day of today and no amount', () => {
    expect(incomeFormValues(undefined, TODAY)).toEqual({
      label: '',
      type: 'base',
      amount: undefined,
      periodicity: 'monthly',
      day: 28,
      start: TODAY,
    });
  });
  it('starts an existing income from its stored values', () => {
    expect(incomeFormValues(salary, TODAY)).toMatchObject({
      label: 'Salaire',
      amount: 240000,
      day: 28,
      start: '2024-01-01',
    });
  });
  it('requires a label and a positive amount, and an end after the start', () => {
    const f = incomeFormValues(salary, TODAY);
    expect(validateIncomeForm(f)).toEqual([]);
    expect(validateIncomeForm({ ...f, label: '  ' })).toEqual(['label']);
    expect(validateIncomeForm({ ...f, amount: 0 })).toEqual(['amount']);
    expect(validateIncomeForm({ ...f, amount: undefined })).toEqual(['amount']);
    expect(validateIncomeForm({ ...f, end: '2023-01-01' })).toEqual(['end']);
  });
  it('keeps type and periodicity consistent', () => {
    const f = incomeFormValues(salary, TODAY);
    const exceptional = withType({ ...f, end: '2030-01-01' }, 'one-off');
    expect(exceptional).toMatchObject({ type: 'one-off', periodicity: 'one-off', end: undefined });
    expect(withType(exceptional, 'bonus').periodicity).toBe('yearly');
    expect(withType(exceptional, 'base').periodicity).toBe('monthly');
    expect(withType(f, 'bonus').periodicity).toBe('monthly');
    expect(withPeriodicity(f, 'one-off').type).toBe('one-off');
    expect(withPeriodicity(withPeriodicity(f, 'one-off'), 'monthly').type).toBe('base');
  });
  it('makes ids from the label that never collide', () => {
    expect(newIncomeId('Prime annuelle', [])).toBe('prime-annuelle');
    expect(newIncomeId('Prime annuelle', ['prime-annuelle', 'prime-annuelle-2'])).toBe(
      'prime-annuelle-3',
    );
    expect(newIncomeId('€€€', [])).toBe('income');
    expect(newIncomeId('Électricité', [])).toBe('electricite');
  });
});

describe('buildIncome', () => {
  const f = incomeFormValues(salary, TODAY);
  it('creates an income with one version from its start', () => {
    const r = buildIncome(
      { ...incomeFormValues(undefined, TODAY), label: ' Prime ', amount: 5000 },
      undefined,
      TODAY,
      ['x'],
    );
    expect(r).toEqual({
      id: 'prime',
      label: 'Prime',
      type: 'base',
      periodicity: 'monthly',
      dayOfMonth: 28,
      start: TODAY,
      versions: [{ effectiveFrom: TODAY, amount: 5000 }],
    });
  });
  it('leaves the history alone when the amount in force is typed again', () => {
    expect(buildIncome(f, salary, TODAY, []).versions).toEqual(salary.versions);
  });
  it('adds a version from the current month for a new amount, so past months keep theirs', () => {
    const r = buildIncome({ ...f, amount: 250000 }, salary, TODAY, []);
    expect(r.versions).toEqual([
      ...salary.versions,
      { effectiveFrom: '2026-11-01', amount: 250000 },
    ]);
  });
  it('replaces a version already dated the same month instead of stacking two', () => {
    const once = buildIncome({ ...f, amount: 250000 }, salary, TODAY, []);
    const twice = buildIncome({ ...f, amount: 260000 }, once, TODAY, []);
    expect(twice.versions.filter((v) => v.effectiveFrom === '2026-11-01')).toEqual([
      { effectiveFrom: '2026-11-01', amount: 260000 },
    ]);
    expect(twice.versions).toHaveLength(3);
  });
  it('drops the day and the end of a one-off, and keeps the id of an existing income', () => {
    const r = buildIncome(
      { ...f, periodicity: 'one-off', type: 'one-off', end: '2030-01-01' },
      salary,
      TODAY,
      [],
    );
    expect(r.id).toBe('salary');
    expect(r.dayOfMonth).toBeUndefined();
    expect(r.end).toBeUndefined();
  });
  it('produces data the engine accepts, whatever the form', () => {
    const base = fictionalBudget();
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }).filter((s) => s.trim() !== ''),
        fc.integer({ min: 1, max: 10_000_000 }),
        fc.constantFrom('monthly', 'quarterly', 'yearly', 'one-off' as const),
        fc.integer({ min: 1, max: 31 }),
        (label, amount, periodicity, day) => {
          const form = withPeriodicity(
            { ...incomeFormValues(undefined, TODAY), label, amount, day },
            periodicity,
          );
          const built = buildIncome(
            form,
            undefined,
            TODAY,
            base.incomes.map((i) => i.id),
          );
          expect(validateBudgetData({ ...base, incomes: [...base.incomes, built] })).toEqual([]);
        },
      ),
    );
  });
});

describe('historyLines', () => {
  it('lists amounts newest first with the months they applied', () => {
    expect(historyLines(salary)).toEqual([
      { amount: 240000, from: '2025-01', to: undefined },
      { amount: 225000, from: '2024-01', to: '2024-12' },
    ]);
  });
  it('never ends before it starts (two versions in the same month)', () => {
    const l = historyLines({
      ...salary,
      versions: [
        { effectiveFrom: '2025-01-05', amount: 1 },
        { effectiveFrom: '2025-01-20', amount: 2 },
      ],
    });
    expect(l[1]).toEqual({ amount: 1, from: '2025-01', to: '2025-01' });
  });
});
