import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import {
  monthSummary,
  occurrencesBetween,
  validateBudgetData,
  type BudgetData,
} from '../../../../src/engine';
import {
  actualFor,
  addVersion,
  amountToText,
  balanceOnDay,
  buildItem,
  cancelTarget,
  checkData,
  deleteItem,
  historyView,
  issueMessageKey,
  lastMonthReal,
  myShareAmount,
  newItemId,
  newValues,
  parseMoney,
  parsePercent,
  parsePrefill,
  plannedForMonth,
  prefillQuery,
  removeVersion,
  savingsPlan,
  upsertItem,
  validateForm,
  valuesFromItem,
  withAddedChange,
  withPeriodicity,
  withRemovedChange,
  withType,
  type ItemFormValues,
} from '../../../../src/ui/screens/items-table-closing/item-form-model';

const TODAY = '2026-11-28';
const valid = (over: Partial<ItemFormValues> = {}): ItemFormValues => ({
  ...newValues('recurring', TODAY, 'Logement'),
  label: 'Loyer',
  amountText: '800',
  dayOfMonth: 5,
  ...over,
});

describe('amounts', () => {
  it('parses what people type', () => {
    expect(parseMoney('800')).toBe(80000);
    expect(parseMoney('12,5')).toBe(1250);
    expect(parseMoney('1 200')).toBe(120000);
    expect(parseMoney(' 0 ')).toBe(0);
  });
  it('rejects text, negatives and empty input', () => {
    for (const bad of ['', 'abc', '-5', '(5)', '1,234,5,6'])
      expect(parseMoney(bad)).toBeUndefined();
  });
  it('writes whole amounts without decimals and keeps cents', () => {
    expect(amountToText(60000)).toBe('600');
    expect(amountToText(1250)).toBe('12,50');
    expect(amountToText(5)).toBe('0,05');
    expect(amountToText(0)).toBe('0');
  });
  it('round-trips any non-negative amount (property)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10 ** 11 }), (units) => {
        expect(parseMoney(amountToText(units))).toBe(units);
      }),
    );
  });
  it('parses percentages into basis points within 0..100', () => {
    expect(parsePercent('50')).toBe(5000);
    expect(parsePercent('33,5 %')).toBe(3350);
    expect(parsePercent('100')).toBe(10000);
    expect(parsePercent('0')).toBe(0);
    expect(parsePercent('101')).toBeUndefined();
    expect(parsePercent('-1')).toBeUndefined();
    expect(parsePercent('x')).toBeUndefined();
  });
  it('computes "Soit 400 € par mois pour vous" and never loses a cent (property)', () => {
    expect(myShareAmount(80000, 5000)).toBe(40000);
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10 ** 9 }),
        fc.integer({ min: 0, max: 10000 }),
        (amount, rate) => {
          const mine = myShareAmount(amount, rate);
          expect(mine).toBeGreaterThanOrEqual(0);
          expect(mine).toBeLessThanOrEqual(amount);
        },
      ),
    );
  });
});

describe('amount history', () => {
  const versions = [
    { effectiveFrom: '2024-01-01', amount: 76000 },
    { effectiveFrom: '2026-01-01', amount: 80000 },
  ];
  it('lists the most recent first, each ending the day before the next change', () => {
    expect(historyView(versions)).toEqual([
      { amount: 80000, from: '2026-01-01' },
      { amount: 76000, from: '2024-01-01', to: '2025-12-31' },
    ]);
    expect(historyView([...versions].reverse())).toEqual(historyView(versions));
  });
  it('ends a period on the day before a mid-month change', () => {
    const h = historyView([
      { effectiveFrom: '2026-01-01', amount: 1 },
      { effectiveFrom: '2026-03-15', amount: 2 },
    ]);
    expect(h[1]!.to).toBe('2026-03-14');
  });
  it('adds a change without touching the past', () => {
    const next = addVersion(versions, '2026-06-01', 85000);
    expect(next.slice(0, 2)).toEqual(versions);
    expect(next).toHaveLength(3);
    expect(versions).toHaveLength(2);
  });
  it('replaces a change made at the same date', () => {
    const next = addVersion(versions, '2026-01-01', 81000);
    expect(next).toHaveLength(2);
    expect(next[1]!.amount).toBe(81000);
  });
  it('removes a change but never the original amount', () => {
    expect(removeVersion(versions, '2026-01-01')).toEqual([versions[0]]);
    expect(removeVersion(versions, '2024-01-01')).toEqual(versions);
    expect(removeVersion([versions[0]!], '2024-01-01')).toEqual([versions[0]]);
  });
  it('the past amounts stay the same in the engine after a change (property)', () => {
    const d = fictionalBudget();
    const item = d.items.find((i) => i.id === 'rent')!;
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 500000 }), (amount) => {
        const changed = { ...item, versions: addVersion(item.versions, '2026-09-01', amount) };
        const next = { ...d, items: d.items.map((i) => (i.id === 'rent' ? changed : i)) };
        const before = occurrencesBetween(d, '2026-01-01', '2026-08-31');
        const after = occurrencesBetween(next, '2026-01-01', '2026-08-31');
        expect(after).toEqual(before);
      }),
      { numRuns: 25 },
    );
  });
});

describe('changes of amount in the form', () => {
  const item = fictionalBudget().items.find((i) => i.id === 'rent')!;
  const base = valuesFromItem(item);
  it('a change after the latest version becomes the amount field, and saving keeps it', () => {
    const v = withAddedChange(base, '2027-01-01', 85000);
    expect(v.amountText).toBe('850');
    expect(buildItem(v, 'rent').versions).toEqual([
      { effectiveFrom: '2026-01-01', amount: 80000 },
      { effectiveFrom: '2027-01-01', amount: 85000 },
    ]);
    expect(base.versions).toHaveLength(1);
  });
  it('a change before the latest version leaves the amount field alone', () => {
    const v = withAddedChange(withAddedChange(base, '2027-01-01', 85000), '2026-06-01', 82000);
    expect(v.amountText).toBe('850');
    expect(v.versions.map((x) => x.amount)).toEqual([80000, 82000, 85000]);
  });
  it('removing the latest change brings back the previous amount', () => {
    const v = withRemovedChange(withAddedChange(base, '2027-01-01', 85000), '2027-01-01');
    expect(v.amountText).toBe('800');
    expect(v.versions).toHaveLength(1);
  });
  it('the original amount cannot be removed', () => {
    const v = withRemovedChange(base, '2026-01-01');
    expect(v).toEqual(base);
  });
});

describe('prefill from the Simuler screen', () => {
  it('reads amount, date, mode and installments', () => {
    expect(
      parsePrefill({ amount: '60000', date: '2026-11-20', mode: 'spread', installments: '3' }),
    ).toEqual({ amount: 60000, date: '2026-11-20', mode: 'spread', installments: 3 });
  });
  it('ignores anything invalid', () => {
    expect(
      parsePrefill({ amount: '-3', date: '2026-02-31', mode: 'x', installments: '0' }),
    ).toEqual({});
    expect(parsePrefill({ amount: '12.5' })).toEqual({});
    expect(parsePrefill({ label: '  ', category: '' })).toEqual({});
  });
  it('fills a one-off form with the amount and the date', () => {
    const v = newValues('one-off', TODAY, 'Autre', { amount: 60000, date: '2026-11-20' });
    expect(v.amountText).toBe('600');
    expect(v.start).toBe('2026-11-20');
    expect(v.periodicity).toBe('one-off');
    expect(validateForm({ ...v, label: 'Achat' })).toEqual({});
  });
  it('fills a spread form with the number of installments', () => {
    const v = newValues('one-off', TODAY, 'Autre', {
      amount: 60000,
      date: '2026-11-20',
      mode: 'spread',
      installments: 3,
    });
    expect(v.spreadOn).toBe(true);
    expect(v.installmentsText).toBe('3');
    expect(buildItem({ ...v, label: 'Achat' }, 'achat').spread).toEqual({ installments: 3 });
  });
  it('fills a recurring form: the day comes from the date, the end from the duration', () => {
    const v = newValues('recurring', TODAY, 'Autre', {
      amount: 999,
      date: '2026-11-20',
      mode: 'recurring',
      installments: 12,
    });
    expect(v.dayOfMonth).toBe(20);
    expect(v.end).toBe('2027-10-20');
  });
  it('does not preset the day of a recurring item without a date', () => {
    expect(newValues('recurring', TODAY, 'Autre').dayOfMonth).toBeUndefined();
  });
  it('carries the simulation to the next screen and back', () => {
    const q = { from: 'simulate', amount: '70000', date: '2026-11-20', other: 'x' };
    expect(prefillQuery(q)).toBe('?from=simulate&amount=70000&date=2026-11-20');
    expect(prefillQuery({})).toBe('');
    expect(cancelTarget(q)).toBe('/simulate?amount=70000&date=2026-11-20');
    expect(cancelTarget({ from: 'simulate' })).toBe('/simulate');
    expect(cancelTarget({})).toBe('/table');
    expect(cancelTarget({ from: 'elsewhere', amount: '1' })).toBe('/table');
  });
});

describe('form validation', () => {
  it('accepts a complete recurring item', () => {
    expect(validateForm(valid())).toEqual({});
  });
  it('requires a label, an amount above zero and, for recurring and savings items, a day', () => {
    expect(validateForm(valid({ label: '  ' })).label).toBeDefined();
    expect(validateForm(valid({ amountText: '' })).amount).toBeDefined();
    expect(validateForm(valid({ amountText: '0' })).amount).toBeDefined();
    expect(validateForm(valid({ dayOfMonth: undefined })).day).toBeDefined();
    expect(validateForm(valid({ type: 'savings', dayOfMonth: undefined })).day).toBeDefined();
  });
  it('does not ask for a day for a variable item, nor for a one-off item (it has a date)', () => {
    expect(validateForm(valid({ type: 'variable', dayOfMonth: undefined }))).toEqual({});
    expect(validateForm(withType(valid({ dayOfMonth: undefined }), 'one-off')).day).toBeUndefined();
  });
  it('checks the end, every-n, installments, sharing and goal', () => {
    expect(validateForm(valid({ end: '2026-01-01' })).end).toBeDefined();
    expect(
      validateForm(valid({ periodicity: 'every-n-months', everyNText: '0' })).everyN,
    ).toBeDefined();
    expect(validateForm(valid({ periodicity: 'every-n-months', everyNText: '2' }))).toEqual({});
    const oneOff = withType(valid(), 'one-off');
    expect(
      validateForm({ ...oneOff, spreadOn: true, installmentsText: '1' }).installments,
    ).toBeDefined();
    expect(validateForm({ ...oneOff, spreadOn: true, installmentsText: '3' })).toEqual({});
    expect(
      validateForm(valid({ shared: true, person: '', myShareText: '50' })).person,
    ).toBeDefined();
    expect(
      validateForm(valid({ shared: true, person: 'Sam', myShareText: '120' })).share,
    ).toBeDefined();
    expect(validateForm(valid({ shared: true, person: 'Sam', myShareText: '50' }))).toEqual({});
    expect(validateForm(valid({ type: 'savings', goalText: '0' })).goal).toBeDefined();
    expect(validateForm(valid({ type: 'savings', goalText: '1 200' }))).toEqual({});
  });
  it('ignores the end of a one-off item', () => {
    expect(
      validateForm({ ...withType(valid(), 'one-off'), end: '2020-01-01' }).end,
    ).toBeUndefined();
  });
});

describe('type and periodicity coherence', () => {
  it('a variable item has no day and is monthly', () => {
    const v = withType(valid({ periodicity: 'yearly' }), 'variable');
    expect(v.dayOfMonth).toBeUndefined();
    expect(v.periodicity).toBe('monthly');
  });
  it('a one-off item has the "once" periodicity, no end and no day', () => {
    const v = withType(valid({ end: '2027-01-01' }), 'one-off');
    expect(v.periodicity).toBe('one-off');
    expect(v.end).toBeUndefined();
    expect(v.dayOfMonth).toBeUndefined();
  });
  it('leaving one-off goes back to monthly and drops the spread', () => {
    const v = withType({ ...withType(valid(), 'one-off'), spreadOn: true }, 'recurring');
    expect(v.periodicity).toBe('monthly');
    expect(v.spreadOn).toBe(false);
  });
  it('picking "Une fois" makes a one-off item and any other periodicity makes it recurring', () => {
    expect(withPeriodicity(valid(), 'one-off').type).toBe('one-off');
    const back = withPeriodicity(withType(valid(), 'one-off'), 'quarterly');
    expect(back.type).toBe('recurring');
    expect(back.periodicity).toBe('quarterly');
    expect(withPeriodicity(valid(), 'yearly').periodicity).toBe('yearly');
  });
  it('savings are never shared', () => {
    expect(withType(valid({ shared: true, person: 'Sam' }), 'savings').shared).toBe(false);
  });
});

describe('building the item', () => {
  it('builds a valid recurring item the engine accepts', () => {
    const d = fictionalBudget();
    const item = buildItem(valid(), 'loyer-2');
    expect(item).toMatchObject({
      id: 'loyer-2',
      type: 'recurring',
      periodicity: 'monthly',
      dayOfMonth: 5,
      versions: [{ effectiveFrom: TODAY, amount: 80000 }],
    });
    expect(validateBudgetData(upsertItem(d, item))).toEqual([]);
  });
  it('stores the other person share as rateBp (my share 50 % gives 5000, 70 % gives 3000)', () => {
    expect(
      buildItem(valid({ shared: true, person: 'Sam', myShareText: '50' }), 'x').sharing,
    ).toMatchObject({
      person: 'Sam',
      rateBp: 5000,
      start: TODAY,
    });
    expect(
      buildItem(valid({ shared: true, person: 'Sam', myShareText: '70' }), 'x').sharing?.rateBp,
    ).toBe(3000);
  });
  it('the shared amount reaches the engine as a reimbursement', () => {
    const d = fictionalBudget();
    const item = buildItem(
      valid({ shared: true, person: 'Sam', myShareText: '50', start: '2026-12-01' }),
      'loyer-2',
    );
    const occ = occurrencesBetween(upsertItem(d, item), '2026-12-01', '2026-12-31').filter(
      (o) => o.itemId === 'loyer-2',
    );
    expect(occ.map((o) => [o.nature, o.amount]).sort()).toEqual([
      ['expense', 80000],
      ['reimbursement', 40000],
    ]);
  });
  it('keeps no day for variable and one-off items and no end for a one-off item', () => {
    const variable = buildItem(valid({ type: 'variable', dayOfMonth: 7 }), 'v');
    expect(variable.dayOfMonth).toBeUndefined();
    const once = buildItem(withType(valid({ end: '2027-01-01' }), 'one-off'), 'o');
    expect(once.end).toBeUndefined();
    expect(once.periodicity).toBe('one-off');
  });
  it('keeps the n of "every n months" only for that periodicity', () => {
    expect(buildItem(valid({ periodicity: 'every-n-months', everyNText: '4' }), 'x').n).toBe(4);
    expect(buildItem(valid({ everyNText: '4' }), 'x').n).toBeUndefined();
  });
  it('stores the goal of a savings item, as an extra field', () => {
    const item = buildItem(valid({ type: 'savings', goalText: '1 200' }), 'x');
    expect(item.goal).toBe(120000);
    expect(buildItem(valid({ type: 'savings' }), 'x').goal).toBeUndefined();
  });
  it('editing the amount changes the latest version only, the past stays', () => {
    const d = fictionalBudget();
    const item = {
      ...d.items.find((i) => i.id === 'rent')!,
      versions: [
        { effectiveFrom: '2024-01-01', amount: 76000 },
        { effectiveFrom: '2026-01-01', amount: 80000 },
      ],
    };
    const v = { ...valuesFromItem(item), amountText: '820' };
    expect(buildItem(v, 'rent').versions).toEqual([
      { effectiveFrom: '2024-01-01', amount: 76000 },
      { effectiveFrom: '2026-01-01', amount: 82000 },
    ]);
  });
  it('round-trips every kind of item through the form values (property)', () => {
    const kinds = fc.record({
      type: fc.constantFrom('recurring', 'one-off', 'variable', 'savings' as const),
      cents: fc.integer({ min: 1, max: 10 ** 8 }),
      day: fc.integer({ min: 1, max: 31 }),
      shared: fc.boolean(),
      share: fc.integer({ min: 0, max: 100 }),
    });
    fc.assert(
      fc.property(kinds, (k) => {
        const values = withType(
          valid({
            amountText: amountToText(k.cents),
            dayOfMonth: k.day,
            shared: k.shared,
            person: 'Sam',
            myShareText: String(k.share),
          }),
          k.type,
        );
        if (k.type === 'recurring' || k.type === 'savings') values.dayOfMonth = k.day;
        expect(validateForm(values)).toEqual({});
        const item = buildItem(values, 'x');
        const again = buildItem(valuesFromItem(item), 'x');
        expect(again).toEqual(item);
        expect(validateBudgetData(upsertItem(fictionalBudget(), item))).toEqual([]);
      }),
    );
  });
  it('makes unique readable ids', () => {
    expect(newItemId('Réparation voiture', [])).toBe('reparation-voiture');
    expect(newItemId('Loyer', ['loyer', 'loyer-2'])).toBe('loyer-3');
    expect(newItemId('!!!', [])).toBe('item');
  });
});

describe('changes to the budget', () => {
  const d = fictionalBudget();
  it('adds a new item and replaces an existing one without mutating the data', () => {
    const snapshot = JSON.stringify(d);
    const added = upsertItem(d, buildItem(valid(), 'new'));
    expect(added.items).toHaveLength(d.items.length + 1);
    const edited = upsertItem(d, { ...d.items[0]!, label: 'Autre nom' });
    expect(edited.items).toHaveLength(d.items.length);
    expect(edited.items[0]!.label).toBe('Autre nom');
    expect(JSON.stringify(d)).toBe(snapshot);
  });
  it('sets, replaces and clears the real amount of a month', () => {
    const item = d.items.find((i) => i.id === 'groceries')!;
    const set = upsertItem(d, item, { month: '2026-12', amount: 38000 });
    expect(actualFor(set, 'groceries', '2026-12')).toBe(38000);
    const replaced = upsertItem(set, item, { month: '2026-12', amount: 39000 });
    expect(replaced.actuals).toHaveLength(1);
    expect(actualFor(replaced, 'groceries', '2026-12')).toBe(39000);
    const cleared = upsertItem(replaced, item, { month: '2026-12', amount: undefined });
    expect(cleared.actuals).toEqual([]);
  });
  it('a real amount changes the actual column and not the planned one (engine)', () => {
    const item = d.items.find((i) => i.id === 'groceries')!;
    const set = upsertItem(d, item, { month: '2026-12', amount: 38000 });
    const s = monthSummary(set, '2026-12');
    expect(s.actual.variableSpending - s.planned.variableSpending).toBe(13000);
    expect(s.actual.closingBalance - s.planned.closingBalance).toBe(-13000);
  });
  it('deletes an item with its real amounts and its event links', () => {
    const withEvent: BudgetData = {
      ...upsertItem(d, d.items[0]!, { month: '2026-12', amount: 1 }),
      events: [
        {
          id: 'e',
          name: 'Event',
          date: '2027-01-01',
          activates: ['rent'],
          stops: ['power', 'rent'],
        },
      ],
    };
    const next = deleteItem(withEvent, 'rent');
    expect(next.items.find((i) => i.id === 'rent')).toBeUndefined();
    expect(next.actuals).toEqual([]);
    expect(next.events[0]).toMatchObject({ activates: [], stops: ['power'] });
    expect(validateBudgetData(next)).toEqual([]);
  });
  it('planned amount of a month: the engine occurrences of the item', () => {
    expect(plannedForMonth(d, 'rent', '2026-12')).toBe(80000);
    expect(plannedForMonth(d, 'groceries', '2026-12')).toBe(25000);
    const typed = { ...d, actuals: [{ itemId: 'rent', month: '2026-12', amount: 1 }] };
    expect(plannedForMonth(typed, 'rent', '2026-12')).toBe(80000);
    expect(plannedForMonth(d, 'rent', '2025-06')).toBe(0);
    expect(plannedForMonth(d, 'salary', '2026-12')).toBe(0);
  });
  it('last month real: an entered real amount, or the closed month line', () => {
    expect(lastMonthReal(d, 'groceries', TODAY)).toBeUndefined();
    const set = upsertItem(
      d,
      d.items.find((i) => i.id === 'groceries')!,
      {
        month: '2026-10',
        amount: 26800,
      },
    );
    expect(lastMonthReal(set, 'groceries', TODAY)).toBe(26800);
  });
  it('balance on a day for the note under a one-off date; none without a checkpoint', () => {
    expect(balanceOnDay(d, undefined, '2026-12-12')).toBeTypeOf('number');
    expect(balanceOnDay({ ...d, checkpoints: [] }, undefined, '2026-12-12')).toBeUndefined();
    // Excluding an item brings its expenses back into the balance.
    expect(balanceOnDay(d, 'rent', '2026-12-12')!).toBeGreaterThan(
      balanceOnDay(d, undefined, '2026-12-12')!,
    );
  });
});

describe('savings goal', () => {
  const d = fictionalBudget();
  const item = buildItem(
    {
      ...newValues('savings', TODAY, 'Épargne'),
      label: 'Voyage',
      amountText: '100',
      dayOfMonth: 28,
      start: '2026-12-01',
    },
    'voyage',
  );
  it('twelve deposits of 100 reach 1 200 in November 2027', () => {
    const p = savingsPlan(d, item, 120000, TODAY)!;
    expect(p).toMatchObject({ deposits: 12, months: 12, reachedIn: '2027-11', saved: 0 });
  });
  it('counts what is already put aside, never more than the goal', () => {
    const later = '2027-03-30';
    expect(savingsPlan(d, item, 120000, later)!.saved).toBe(40000);
    expect(savingsPlan(d, item, 120000, '2030-01-01')!.saved).toBe(120000);
  });
  it('rounds the number of deposits up and follows the periodicity', () => {
    const quarterly = { ...item, periodicity: 'quarterly' as const };
    const p = savingsPlan(d, quarterly, 25000, TODAY)!;
    expect(p.deposits).toBe(3);
    expect(p.months).toBe(9);
    expect(p.reachedIn).toBe('2027-06');
  });
  it('starts next month when the day has already passed on the first month', () => {
    const open = { ...item, start: '2026-12-01', dayOfMonth: 28 };
    expect(savingsPlan(d, open, 10000, TODAY)!.reachedIn).toBe('2026-12');
    const passed = { ...item, start: '2026-12-29', dayOfMonth: 28 };
    expect(savingsPlan(d, passed, 10000, TODAY)!.reachedIn).toBe('2027-01');
  });
  it('gives no plan without a usable amount, goal or day', () => {
    expect(savingsPlan(d, item, 0, TODAY)).toBeUndefined();
    expect(savingsPlan(d, { ...item, dayOfMonth: undefined }, 1000, TODAY)).toBeUndefined();
    expect(savingsPlan(d, { ...item, versions: [] }, 1000, TODAY)).toBeUndefined();
  });
});

describe('checking the result with the engine', () => {
  it('is valid for sane data', () => {
    expect(checkData(fictionalBudget())).toEqual({ valid: true, keys: [] });
  });
  it('turns engine issues into readable message keys', () => {
    const d = fictionalBudget();
    const bad = { ...d, items: [{ ...d.items[0]!, end: '2020-01-01' }] };
    const r = checkData(bad);
    expect(r.valid).toBe(false);
    expect(r.keys).toContain('error.endBeforeStart');
    expect(issueMessageKey('items[0].dayOfMonth: integer 1..31 expected')).toBe('error.day');
    expect(issueMessageKey('whatever else')).toBeUndefined();
    expect(checkData({ ...d, closedMonths: [{} as never] }).keys).toContain('error.engineGeneric');
  });
});
