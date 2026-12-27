import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import {
  closeMonth,
  occurrencesBetween,
  validateBudgetData,
  type BudgetData,
} from '../../../../src/engine';
import {
  buildItem,
  deleteItem,
  newItemId,
  newValues,
  parsePrefill,
  savingsPlan,
  validateForm,
  valuesFromItem,
  type ItemFormValues,
} from '../../../../src/ui/screens/items-table-closing/item-form-model';
import {
  closeMonthOf,
  closingBlock,
  closingView,
  estimatedDays,
  reopenBlock,
  reopenMonthOf,
} from '../../../../src/ui/screens/items-table-closing/closing-model';
import { buildTableView } from '../../../../src/ui/screens/items-table-closing/table-model';

const TODAY = '2026-11-28';
const valid = (over: Partial<ItemFormValues> = {}): ItemFormValues => ({
  ...newValues('recurring', TODAY, 'Logement'),
  label: 'Loyer',
  amountText: '800',
  dayOfMonth: 5,
  ...over,
});
const oneOff = (over: Partial<ItemFormValues> = {}): ItemFormValues => ({
  ...newValues('one-off', TODAY, 'Autre'),
  label: 'Achat',
  amountText: '600',
  ...over,
});

describe('installments', () => {
  it('are bounded to 2..120 in the form', () => {
    const at = (n: string) =>
      validateForm(oneOff({ spreadOn: true, installmentsText: n })).installments;
    expect(at('1')).toBeDefined();
    expect(at('2')).toBeUndefined();
    expect(at('120')).toBeUndefined();
    expect(at('121')).toBeDefined();
    expect(at('99999999')).toBeDefined();
  });
  it('are ignored in the prefill outside 2..120', () => {
    expect(parsePrefill({ installments: '120' }).installments).toBe(120);
    expect(parsePrefill({ installments: '121' }).installments).toBeUndefined();
    expect(parsePrefill({ installments: '1' }).installments).toBeUndefined();
    expect(parsePrefill({ installments: '9999999' }).installments).toBeUndefined();
  });
});

describe('item identifiers', () => {
  it('never clash with a route word or an income', () => {
    expect(newItemId('New', [])).toBe('new-2');
    expect(newItemId('Recurring', [])).toBe('recurring-2');
    expect(newItemId('Savings', [])).toBe('savings-2');
    expect(newItemId('Salaire', [], ['salaire'])).toBe('salaire-2');
    expect(newItemId('Newsletter', [])).toBe('newsletter');
  });
});

describe('building an existing item', () => {
  it('keeps the sharing window and only updates person and rate', () => {
    const original = {
      ...buildItem(valid({ shared: true, person: 'Léa', myShareText: '50' }), 'rent'),
      sharing: { person: 'Léa', rateBp: 5000, start: '2025-03-01', end: '2027-03-01' },
    };
    const v = {
      ...valuesFromItem(original),
      myShareText: '70',
      person: 'Marc',
      start: '2026-01-01',
    };
    expect(buildItem(v, 'rent', { original }).sharing).toEqual({
      person: 'Marc',
      rateBp: 3000,
      start: '2025-03-01',
      end: '2027-03-01',
    });
    const fresh = buildItem(valid({ shared: true, person: 'Léa' }), 'x', {
      original: buildItem(valid(), 'x'),
    });
    expect(fresh.sharing!.start).toBe(TODAY);
  });
  it('adds a version from the given day rather than rewriting a past one', () => {
    const multi = {
      ...valid(),
      versions: [
        { effectiveFrom: '2026-01-01', amount: 70000 },
        { effectiveFrom: '2026-06-01', amount: 80000 },
      ],
      amountText: '900',
    };
    expect(buildItem(multi, 'rent', { amountFrom: '2026-11-01' }).versions).toEqual([
      { effectiveFrom: '2026-01-01', amount: 70000 },
      { effectiveFrom: '2026-06-01', amount: 80000 },
      { effectiveFrom: '2026-11-01', amount: 90000 },
    ]);
    const same = { ...multi, amountText: '800' };
    expect(buildItem(same, 'rent', { amountFrom: '2026-11-01' }).versions).toHaveLength(2);
    const future = {
      ...multi,
      versions: [multi.versions[0]!, { effectiveFrom: '2027-01-01', amount: 80000 }],
    };
    expect(buildItem(future, 'rent', { amountFrom: '2026-11-01' }).versions.at(-1)).toEqual({
      effectiveFrom: '2027-01-01',
      amount: 90000,
    });
    expect(buildItem({ ...oneOff(), versions: multi.versions }, 'a').versions).toHaveLength(1);
  });
});

describe('savings plan', () => {
  const d = fictionalBudget();
  const savings = (over: Partial<ItemFormValues>) =>
    buildItem(
      {
        ...newValues('savings', TODAY, 'Épargne'),
        label: 'Voyage',
        amountText: '100',
        dayOfMonth: 28,
        start: '2026-12-01',
        ...over,
      },
      'v',
    );
  it('takes the first deposit of a quarterly plan from the engine occurrences', () => {
    const item = savings({ periodicity: 'quarterly' });
    const months = occurrencesBetween(
      { ...d, items: [item], incomes: [] },
      '2026-12-01',
      '2028-12-31',
    )
      .filter((o) => o.itemId === 'v')
      .map((o) => o.month);
    expect(savingsPlan(d, item, 30000, TODAY)!.reachedIn).toBe(months[2]);
  });
  it('follows the amount versions', () => {
    const stepped = {
      ...savings({}),
      versions: [
        { effectiveFrom: '2026-12-01', amount: 10000 },
        { effectiveFrom: '2027-02-01', amount: 20000 },
      ],
    };
    // 100 in December and January, then 200 a month: 1 000 is reached with the 6th deposit.
    expect(savingsPlan(d, stepped, 100000, TODAY)).toMatchObject({
      deposits: 6,
      reachedIn: '2027-05',
    });
  });
  it('gives no plan when the end date comes before the goal', () => {
    expect(savingsPlan(d, { ...savings({}), end: '2027-02-28' }, 100000, TODAY)).toBeUndefined();
  });
});

describe('deleting an item', () => {
  it('drops events left with nothing to do', () => {
    const data = {
      ...fictionalBudget(),
      events: [
        { id: 'e1', name: 'Seul', date: '2026-12-01', activates: ['rent'], stops: [] },
        { id: 'e2', name: 'Double', date: '2026-12-01', activates: ['rent'], stops: ['power'] },
      ],
    };
    const after = deleteItem(data, 'rent');
    expect(after.events.map((e) => e.id)).toEqual(['e2']);
    expect(after.events[0]!.activates).toEqual([]);
  });
  it('prunes the scenarios inside the data, in the pure function', () => {
    const scenarios = [
      {
        id: 's1',
        name: 'A',
        remove: ['rent', 'power'],
        changes: [
          { itemId: 'rent', amount: 1 },
          { itemId: 'power', amount: 2 },
        ],
      },
      { id: 's2', name: 'B', remove: ['power'], changes: [] },
    ];
    const data = { ...fictionalBudget(), scenarios };
    const after = deleteItem(data, 'rent');
    expect(after.scenarios[0]).toMatchObject({
      remove: ['power'],
      changes: [{ itemId: 'power', amount: 2 }],
    });
    expect(after.scenarios[1]).toBe(scenarios[1]);
    expect(validateBudgetData(after)).toEqual([]);
    expect(deleteItem(data, 'unknown').scenarios).toEqual(scenarios);
  });
  it('also drops a switched-off event left with nothing to do', () => {
    const data = {
      ...fictionalBudget(),
      events: [
        {
          id: 'e1',
          name: 'Off',
          date: '2026-12-01',
          activates: ['rent'],
          stops: [],
          enabled: false,
        },
      ],
    };
    expect(deleteItem(data, 'rent').events).toEqual([]);
  });
});

describe('table rows', () => {
  const base = fictionalBudget();
  it('lists the items with no occurrence in the 12 months', () => {
    const data: BudgetData = {
      ...base,
      items: [
        ...base.items,
        {
          ...base.items[0]!,
          id: 'old',
          label: 'Ancien abonnement',
          end: '2026-03-31',
        },
        {
          ...base.items[0]!,
          id: 'past',
          label: 'Achat passé',
          type: 'one-off',
          periodicity: 'one-off',
          start: '2026-02-10',
          dayOfMonth: undefined,
          versions: [{ effectiveFrom: '2026-02-10', amount: 5000 }],
        },
      ],
    };
    const view = buildTableView(data, TODAY);
    expect(view.unlisted.map((i) => i.id)).toEqual(['past', 'old']);
    expect(buildTableView(base, TODAY).unlisted).toEqual([]);
  });
  it('resolves a row by its block: items only for the fixed and variable blocks', () => {
    // The engine itself cannot keep an item and an income with the same id apart (its lines are keyed by id), so
    // new ids avoid collisions (see newItemId); the table still never reads an income line as an item.
    const view = buildTableView(base, TODAY, 2);
    const income = view.blocks.find((b) => b.id === 'income')!.rows[0]!;
    expect(income.label).toBe('Salaire');
    expect(income.target!('2026-11')).toBe('/settings/incomes/salary?back=table');
    const fixed = view.blocks.find((b) => b.id === 'fixed')!.rows[0]!;
    expect(fixed.target!('2026-11')).toBe('/items/rent?month=2026-11');
  });
  it('gives savings their own block, outside the total of the expenses', () => {
    const data: BudgetData = {
      ...base,
      items: [
        ...base.items,
        buildItem(
          {
            ...newValues('savings', TODAY, 'Épargne'),
            label: 'Voyage',
            amountText: '100',
            dayOfMonth: 20,
            start: '2026-01-01',
          },
          'voyage',
        ),
      ],
    };
    const view = buildTableView(data, TODAY, 3);
    expect(view.blocks.map((b) => b.id)).toEqual(['fixed', 'savings', 'variable', 'income']);
    expect(view.blocks[1]!.rows.map((r) => r.label)).toEqual(['Voyage']);
    expect(view.blocks[0]!.rows.map((r) => r.label)).not.toContain('Voyage');
    // The total is exactly what the fixed and variable blocks show (plus the untracked estimate).
    const visible = (i: number) =>
      view.blocks
        .filter((b) => b.id === 'fixed' || b.id === 'variable')
        .flatMap((b) => b.rows)
        .reduce((s, r) => s + (r.values[i] ?? 0), 0);
    for (let i = 0; i < 3; i++) expect(view.totals[i]).toBe(visible(i));
  });
});

describe('closing guards', () => {
  const d = fictionalBudget(); // start 2026-01, first checkpoint in October
  it('allows the month before the current one', () => {
    expect(closingBlock(d, '2026-10', TODAY)).toBeUndefined();
  });
  it('refuses the current and future months', () => {
    expect(closingBlock(d, '2026-11', TODAY)).toEqual({ reason: 'tooEarly' });
    expect(closingBlock(d, '2027-03', TODAY)).toEqual({ reason: 'tooEarly' });
  });
  it('refuses months before the start of the budget', () => {
    expect(closingBlock(d, '2025-12', TODAY)).toEqual({ reason: 'beforeStart' });
  });
  it('requires the previous month to be closed first', () => {
    const later = '2027-01-15';
    expect(closingBlock(d, '2026-11', later)).toEqual({ reason: 'previousOpen', month: '2026-10' });
    const closed = closeMonth(d, '2026-10');
    expect(closingBlock(closed, '2026-11', later)).toBeUndefined();
  });
  it('does not close a blocked month', () => {
    expect(closeMonthOf(d, '2026-11', TODAY)).toBe(d);
    expect(closeMonthOf(d, '2026-10', TODAY).closedMonths).toHaveLength(1);
  });
  it('blocks reopening while a later month is closed, naming the latest one', () => {
    const data = closeMonth(closeMonth(d, '2026-09'), '2026-10');
    expect(reopenBlock(data, '2026-09')).toBe('2026-10');
    expect(reopenBlock(data, '2026-10')).toBeUndefined();
    expect(reopenMonthOf(data, '2026-09')).toBe(data);
    expect(reopenMonthOf(data, '2026-10').closedMonths.map((m) => m.month)).toEqual(['2026-09']);
  });
});

describe('closed month per-day figure', () => {
  const later = (closed: BudgetData): BudgetData => ({
    ...closed,
    checkpoints: [
      ...closed.checkpoints,
      { id: 'cp-late', date: '2026-10-28', amount: 90000 },
      { id: 'cp-dec', date: '2026-12-05', amount: 80000 },
    ],
  });
  it('closing records the days that carried the estimate, and the view reads them', () => {
    const open = fictionalBudget();
    const days = estimatedDays(open, '2026-10');
    const closed = closeMonthOf(open, '2026-10');
    expect(closed.closedMonths[0]!.closedDays).toBe(days);
    const before = closingView(closed, '2026-10');
    expect(before.untrackedPerDay).toBe(3300);
    // Checkpoints added later do not move the figure of a closed month.
    expect(closingView(later(closed), '2026-10').untrackedPerDay).toBe(before.untrackedPerDay);
  });
  it('a month closed without the field falls back to the live estimate', () => {
    const closed = closeMonth(fictionalBudget(), '2026-10');
    expect(closed.closedMonths[0]!.closedDays).toBeUndefined();
    const before = closingView(closed, '2026-10');
    expect(closingView(later(closed), '2026-10').untrackedPerDay).not.toBe(before.untrackedPerDay);
  });
  it('is zero when no day carried an estimate', () => {
    const closed = closeMonth(fictionalBudget(), '2026-10', 0);
    expect(closingView(closed, '2026-10').untrackedPerDay).toBe(0);
  });
});
