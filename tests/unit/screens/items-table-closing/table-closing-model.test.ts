import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { balanceAt, closeMonth, monthSummary, type BudgetData } from '../../../../src/engine';
import {
  closeMonthOf,
  closingView,
  defaultClosingMonth,
  estimatedDays,
  isClosed,
  isValidMonth,
  reopenMonthOf,
  untrackedPerDay,
} from '../../../../src/ui/screens/items-table-closing/closing-model';
import {
  columnLabel,
  currencySymbol,
  dayAndMonthLong,
  monthName,
  monthNameCapitalised,
  monthYearShort,
} from '../../../../src/ui/screens/items-table-closing/names';
import { buildTableView } from '../../../../src/ui/screens/items-table-closing/table-model';
import { openingAmount } from '../../../../src/ui/screens/items-table-closing/opening-model';
import { applyCheckpoint } from '../../../../src/ui/screens/home-checkpoint-simulate/checkpoint-model';
import { upsertItem } from '../../../../src/ui/screens/items-table-closing/item-form-model';

const TODAY = '2026-11-28';
const d = fictionalBudget();

describe('monthly table', () => {
  const view = buildTableView(d, TODAY, 4);
  it('starts at the current month and has one column per month', () => {
    expect(view.columns.map((c) => c.month)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(view.columns[0]!.isToday).toBe(true);
    expect(view.columns.filter((c) => c.isToday)).toHaveLength(1);
  });
  it('has the three blocks in order, then the untracked estimate inside the current-spending block', () => {
    expect(view.blocks.map((b) => b.id)).toEqual(['fixed', 'variable', 'income']);
    expect(view.blocks[0]!.rows.map((r) => r.label)).toEqual([
      'Loyer ou crédit',
      'Électricité',
      'Internet',
      'Assurance auto',
      'Abonnements',
    ]);
    const variable = view.blocks[1]!.rows;
    expect(variable.map((r) => r.label ?? r.special)).toEqual([
      'Courses',
      'Carburant',
      'untracked',
    ]);
    expect(view.blocks[2]!.rows.map((r) => r.label)).toEqual(['Salaire']);
  });
  it('writes "le 5" style hints from the item day and "variable" for envelopes', () => {
    expect(view.blocks[0]!.rows[0]!.sub).toEqual({ kind: 'day', day: 5 });
    expect(view.blocks[1]!.rows[0]!.sub).toEqual({ kind: 'variable' });
    expect(view.blocks[1]!.rows[2]!.sub).toEqual({ kind: 'estimate' });
    expect(view.blocks[2]!.rows[0]!.sub).toEqual({ kind: 'day', day: 28 });
  });
  it('shows the engine amounts: rent 800, groceries 250, salary 2 400', () => {
    expect(view.blocks[0]!.rows[0]!.values).toEqual([80000, 80000, 80000, 80000]);
    expect(view.blocks[1]!.rows[0]!.values[0]).toBe(25000);
    expect(view.blocks[2]!.rows[0]!.values[0]).toBe(240000);
  });
  it('the untracked row is the engine estimate of each month', () => {
    const untracked = view.blocks[1]!.rows[2]!;
    const expected = [0, 1, 2, 3].map(
      (i) => monthSummary(d, ['2026-11', '2026-12', '2027-01', '2027-02'][i]!).actual.untracked,
    );
    expect(untracked.values).toEqual(expected);
    expect(untracked.values[0]).toBe(99000);
  });
  it('total of the expenses = charges + variable + untracked, without the income and savings', () => {
    const rows = view.blocks.slice(0, 2).flatMap((b) => b.rows);
    view.totals.forEach((total, i) => {
      expect(total).toBe(rows.reduce((sum, r) => sum + r.values[i]!, 0));
    });
  });
  const expectColumnsToAddUp = (v: ReturnType<typeof buildTableView>) =>
    v.closings.forEach((closing, i) => {
      expect(v.openings[i]!.value + v.incomes[i]! - v.totals[i]! - v.savings[i]!).toBe(closing);
    });
  it('every column adds up: opening + income − spending − savings = closing', () => {
    expectColumnsToAddUp(view);
    const savings = upsertItem(d, {
      ...d.items[0]!,
      id: 'trip',
      label: 'Voyage',
      type: 'savings',
      dayOfMonth: 20,
    });
    const v = buildTableView(savings, TODAY, 4);
    expect(v.savings.some((x) => x > 0)).toBe(true);
    expectColumnsToAddUp(v);
    expectColumnsToAddUp(buildTableView(closeMonth(d, '2026-11'), TODAY, 4));
    expectColumnsToAddUp(
      buildTableView(upsertItem(d, d.items[0]!, { month: '2026-11', amount: 81000 }), TODAY, 4),
    );
  });
  it('a month starts with the balance the month before ended with', () => {
    for (let i = 1; i < view.columns.length; i++)
      expect(view.openings[i]!.value).toBe(view.closings[i - 1]);
  });
  it('real amounts keep the months chained: known balances stay, later months follow', () => {
    const rent = d.items.find((i) => i.id === 'rent')!;
    const groceries = d.items.find((i) => i.id === 'groceries')!;
    const chosen: BudgetData = { ...d, budget: { ...d.budget, untrackedMonthly: 90000 } };
    const before = buildTableView(chosen, TODAY, 4);
    const chained = (v: typeof before) => {
      expectColumnsToAddUp(v);
      for (let i = 1; i < v.columns.length; i++)
        expect(v.openings[i]!.value).toBe(v.closings[i - 1]);
    };
    // To come: December ends 100 lower, and so does every month after it.
    for (const [item, amount] of [
      [rent, 90000],
      [groceries, 35000],
    ] as const) {
      const v = buildTableView(upsertItem(chosen, item, { month: '2026-12', amount }), TODAY, 4);
      chained(v);
      expect(v.closings.map((c, i) => c - before.closings[i]!)).toEqual([
        0, -10000, -10000, -10000,
      ]);
    }
    // Paid on 5 November, before the balance of the 15th: that balance already contains it.
    const past = buildTableView(
      upsertItem(chosen, rent, { month: '2026-11', amount: 81000 }),
      TODAY,
      4,
    );
    chained(past);
    expect(past.totals[0]).toBe(before.totals[0]);
    expect(balanceAt(upsertItem(d, rent, { month: '2026-11', amount: 81000 }), '2026-11-15')).toBe(
      120000,
    );
  });
  it('a real amount on an adjustable deposit is kept, and the later deposits make up for it', () => {
    const poor: BudgetData = {
      ...d,
      incomes: d.incomes.map((i) => ({ ...i, start: '2027-01-01' })),
    };
    const trip: BudgetData['items'][number] = {
      ...d.items[0]!,
      id: 'trip',
      label: 'Voyage',
      type: 'savings',
      dayOfMonth: 1,
      versions: [{ effectiveFrom: '2026-01-01', amount: 50000 }],
    };
    const lowered = buildTableView(upsertItem(poor, trip), TODAY, 3);
    expect(lowered.savings[1]).toBeLessThan(50000);
    const typed = buildTableView(
      upsertItem(poor, trip, { month: '2026-12', amount: 50000 }),
      TODAY,
      3,
    );
    expect(typed.savings[1]).toBe(50000);
    expect(typed.openings[2]!.value).toBe(typed.closings[1]);
    expectColumnsToAddUp(typed);
    const row = typed.blocks.find((b) => b.id === 'savings')!.rows[0]!;
    expect(row.statuses.slice(1)).toEqual(['actual', 'planned']);
  });
  it('an opening can be typed once its day has come: estimated, then entered', () => {
    expect(view.openings.map((o) => [o.date, o.state, o.editable])).toEqual([
      ['2026-10-31', 'estimated', true],
      ['2026-11-30', 'computed', false],
      ['2026-12-31', 'computed', false],
      ['2027-01-31', 'computed', false],
    ]);
    const { data } = applyCheckpoint(d, { date: '2026-10-31', amount: 123456 });
    const v = buildTableView(data, TODAY, 4);
    expect(v.openings[0]).toMatchObject({ value: 123456, state: 'entered', editable: true });
    expect(v.openings[0]!.checkpoint?.date).toBe('2026-10-31');
    expectColumnsToAddUp(v);
    // The month before ends with it, and the forecast still starts from the latest balance.
    expect(buildTableView(data, TODAY, 1, '2026-10').closings[0]).toBe(123456);
    expect(balanceAt(data, '2026-11-15')).toBe(120000);
  });
  it('the opening of a closed month is frozen', () => {
    const o = buildTableView(closeMonth(d, '2026-11'), TODAY, 1).openings[0]!;
    expect(o).toMatchObject({ state: 'computed', editable: false });
  });
  it('the opening day follows the start day of the budget month', () => {
    const shifted: BudgetData = { ...d, budget: { ...d.budget, periodStartDay: 28 } };
    const o = buildTableView(shifted, TODAY, 1).openings[0]!;
    expect(o).toMatchObject({ date: '2026-11-27', editable: true });
  });
  it('reads a typed balance, negative with the switch or a minus sign', () => {
    expect(openingAmount('1 892,45', false)).toBe(189245);
    expect(openingAmount('50', true)).toBe(-5000);
    expect(openingAmount('-50', false)).toBe(-5000);
    expect(openingAmount('-50', true)).toBe(-5000);
    expect(openingAmount('0', true)).toBe(0);
    expect(openingAmount('', false)).toBeUndefined();
  });
  it('cells are planned after the last checkpoint month and actual before it', () => {
    expect(view.columns.map((c) => c.cellStatus)).toEqual([
      'actual',
      'planned',
      'planned',
      'planned',
    ]);
    const earlier = buildTableView(d, '2026-10-05', 3);
    expect(earlier.columns.map((c) => c.cellStatus)).toEqual(['actual', 'actual', 'planned']);
  });
  it('a closed month is closed and keeps its frozen figures', () => {
    const closed = closeMonth(d, '2026-11');
    const v = buildTableView(closed, TODAY, 3);
    expect(v.columns[0]!.cellStatus).toBe('closed');
    expect(v.columns[1]!.cellStatus).toBe('planned');
    const frozen = closeMonth(
      upsertItem(d, d.items[0]!, { month: '2026-11', amount: 81000 }),
      '2026-11',
    );
    const later = { ...frozen, actuals: [] };
    expect(buildTableView(later, TODAY, 1).blocks[0]!.rows[0]!.values[0]).toBe(81000);
  });
  it('a real amount replaces the planned one in its month only', () => {
    const next = upsertItem(
      d,
      d.items.find((i) => i.id === 'groceries')!,
      {
        month: '2026-12',
        amount: 38000,
      },
    );
    const row = buildTableView(next, TODAY, 3).blocks[1]!.rows[0]!;
    expect(row.values).toEqual([25000, 38000, 25000]);
  });
  it('without provision the untracked row shows only what the balances reveal', () => {
    const none: BudgetData = { ...d, budget: { ...d.budget, provisionEnabled: false } };
    const v = buildTableView(none, TODAY, 2);
    expectColumnsToAddUp(v);
    const row = v.blocks.flatMap((b) => b.rows).find((r) => r.special === 'untracked');
    expect(row!.values[0]).not.toBe(0);
    expect(row!.values[1]).toBe(0);
    const later = buildTableView(none, TODAY, 2, '2026-12').blocks.flatMap((b) => b.rows);
    expect(later.some((r) => r.special === 'untracked')).toBe(false);
  });
  it('leads a cell to the item form of that month, an income to its own form', () => {
    expect(view.blocks[0]!.rows[0]!.target!('2026-12')).toBe('/items/rent?month=2026-12');
    expect(view.blocks[2]!.rows[0]!.target!('2026-12')).toBe('/settings/incomes/salary?back=table');
  });
  it('shows the reimbursement of a shared item in the income block', () => {
    const shared = upsertItem(d, {
      ...d.items[0]!,
      sharing: { person: 'Sam', rateBp: 5000, start: '2026-01-01' },
    });
    const rows = buildTableView(shared, TODAY, 2).blocks.find((b) => b.id === 'income')!.rows;
    const r = rows.find((x) => x.special === 'reimbursement')!;
    expect(r.of).toBe('Loyer ou crédit');
    expect(r.values[0]).toBe(40000);
    expect(r.target!('2026-11')).toBe('/items/rent');
  });
  it('shows a negative closing with the sign kept in the data', () => {
    const poor: BudgetData = { ...d, incomes: [] };
    const v = buildTableView(poor, TODAY, 3);
    expect(v.closings.some((r) => r < 0)).toBe(true);
  });
  it('is stable for an empty budget', () => {
    const empty: BudgetData = { ...d, items: [], incomes: [], checkpoints: [] };
    const v = buildTableView(empty, TODAY, 2);
    expect(v.blocks).toEqual([]);
    expect(v.totals).toEqual([0, 0]);
  });
});

describe('closing', () => {
  it('offers the month before the current one', () => {
    expect(defaultClosingMonth('2026-11-28')).toBe('2026-10');
    expect(defaultClosingMonth('2026-01-03')).toBe('2025-12');
  });
  it('validates months', () => {
    expect(isValidMonth('2026-10')).toBe(true);
    expect(isValidMonth('2026-13')).toBe(false);
    expect(isValidMonth('abc')).toBe(false);
    expect(isValidMonth(undefined)).toBe(false);
  });
  it('shows opening, income, charges, variable, untracked and closing in that order', () => {
    const v = closingView(d, '2026-10');
    expect(v.rows.map((r) => r.key)).toEqual([
      'opening',
      'income',
      'fixed',
      'variable',
      'untracked',
      'final',
    ]);
    const s = monthSummary(d, '2026-10');
    expect(v.rows[0]).toMatchObject({ planned: s.planned.opening, actual: s.actual.opening });
    expect(v.rows[2]!.planned).toBe(-985_00);
    expect(v.rows[3]!.planned).toBe(-310_00);
    expect(v.rows[1]!.planned).toBe(2400_00);
  });
  it('the final balance is the sum of the lines above it (planned and actual)', () => {
    const v = closingView(d, '2026-10');
    const sum = (key: 'planned' | 'actual') =>
      v.rows.slice(0, -1).reduce((acc, r) => acc + r[key], 0);
    expect(sum('planned')).toBe(v.rows.at(-1)!.planned);
    expect(sum('actual')).toBe(v.rows.at(-1)!.actual);
  });
  it('adds a savings line only when there are savings', () => {
    const withSavings = upsertItem(d, {
      id: 's',
      label: 'Voyage',
      category: 'Épargne',
      type: 'savings',
      periodicity: 'monthly',
      dayOfMonth: 20,
      start: '2026-01-01',
      versions: [{ effectiveFrom: '2026-01-01', amount: 10000 }],
    });
    expect(closingView(withSavings, '2026-10').rows.map((r) => r.key)).toContain('savings');
    expect(closingView(d, '2026-10').rows.map((r) => r.key)).not.toContain('savings');
  });
  it('computes the per-day untracked spending (33 € in the fiction data), not a typed figure', () => {
    const v = closingView(d, '2026-10');
    expect(v.untrackedPerDay).toBe(3300);
    expect(estimatedDays(d, '2026-10')).toBe(16);
    expect(estimatedDays(d, '2026-11')).toBe(15);
    expect(estimatedDays(d, '2026-12')).toBe(31);
    expect(untrackedPerDay(d, '2026-12', 31 * 3300)).toBe(3300);
    expect(untrackedPerDay({ ...d, checkpoints: [] }, '2026-10', 5000)).toBe(0);
  });
  it('actual differs from planned only through real amounts entered on items', () => {
    const none = closingView(d, '2026-10');
    expect(none.gap).toBe(0);
    expect(none.rows.every((r) => r.planned === r.actual)).toBe(true);
    const edited = upsertItem(
      d,
      d.items.find((i) => i.id === 'groceries')!,
      {
        month: '2026-10',
        amount: 28200,
      },
    );
    const v = closingView(edited, '2026-10');
    expect(v.rows.find((r) => r.key === 'variable')).toMatchObject({
      planned: -31000,
      actual: -34200,
    });
    expect(v.gap).toBe(-3200);
  });
  it('closing freezes the month and is idempotent; reopening restores the live figures', () => {
    const closed = closeMonthOf(d, '2026-10');
    expect(isClosed(closed, '2026-10')).toBe(true);
    expect(closeMonthOf(closed, '2026-10')).toBe(closed);
    expect(closingView(closed, '2026-10').closed).toBe(true);
    const reopened = reopenMonthOf(closed, '2026-10');
    expect(isClosed(reopened, '2026-10')).toBe(false);
    expect(reopened.closedMonths).toEqual([]);
  });
  it('a closed month does not move when the budget changes afterwards', () => {
    const closed = closeMonthOf(
      upsertItem(
        d,
        d.items.find((i) => i.id === 'groceries')!,
        { month: '2026-10', amount: 28200 },
      ),
      '2026-10',
    );
    const before = closingView(closed, '2026-10').rows;
    const changed = upsertItem(closed, {
      ...closed.items[0]!,
      label: 'x',
      versions: [{ effectiveFrom: '2026-01-01', amount: 1 }],
    });
    expect(closingView(changed, '2026-10').rows).toEqual(before);
  });
});

describe('names', () => {
  it('formats months and days in French', () => {
    expect(monthName('2026-10')).toBe('octobre');
    expect(monthNameCapitalised('2026-10')).toBe('Octobre');
    expect(dayAndMonthLong('2026-12-12')).toBe('12 décembre');
    expect(dayAndMonthLong('2026-12-01')).toBe('1 décembre');
    expect(monthYearShort('2026-01-15')).toBe('janv. 2026');
    expect(columnLabel('2026-11')).toBe('Nov.');
    expect(columnLabel('2027-01')).toBe('Janv.');
    expect(currencySymbol('EUR')).toBe('€');
  });
});

describe('living envelope of a closed month', () => {
  const withEnvelope = (monthly: number): BudgetData => ({
    ...d,
    budget: { ...d.budget, untrackedMonthly: monthly },
  });

  it('closing with an envelope: the view carries the frozen figures and what is over', () => {
    const under = closingView(closeMonthOf(withEnvelope(150000), '2026-10'), '2026-10');
    expect(under.living).toEqual({ budget: 77415, spent: 52800, over: 0 });
    const over = closingView(closeMonthOf(withEnvelope(40000), '2026-10'), '2026-10');
    expect(over.living).toEqual({ budget: 20640, spent: 52800, over: 32160 });
  });

  it('closing without an envelope, and a month closed before the field existed: no living figures', () => {
    expect(closingView(closeMonthOf(d, '2026-10'), '2026-10').living).toBeUndefined();
    const older = closeMonthOf(withEnvelope(150000), '2026-10');
    delete older.closedMonths[0]!.living;
    expect(closingView(older, '2026-10').living).toBeUndefined();
  });

  it('the figures are frozen: a new envelope later does not change the closed month', () => {
    const closed = closeMonthOf(withEnvelope(150000), '2026-10');
    const later = { ...closed, budget: { ...closed.budget, untrackedMonthly: 10000 } };
    expect(closingView(later, '2026-10').living).toEqual({ budget: 77415, spent: 52800, over: 0 });
  });

  it('the table shows the frozen untracked amount of a closed month, so that its column adds up', () => {
    const closed = closeMonthOf(withEnvelope(150000), '2026-10');
    const view = buildTableView(closed, TODAY, 3, '2026-10');
    const row = view.blocks.flatMap((b) => b.rows).find((r) => r.special === 'untracked')!;
    const summary = monthSummary(closed, '2026-10').actual;
    expect(row.values[0]).toBe(summary.untracked);
    expect(view.openings[0]!.value + view.incomes[0]! - view.totals[0]! - view.savings[0]!).toBe(
      view.closings[0],
    );
    // Open months keep the estimate.
    expect(row.values[1]).toBe(monthSummary(closed, '2026-11').actual.untracked);
  });

  it('a month closed without an envelope keeps showing its frozen estimate', () => {
    const closed = closeMonthOf(d, '2026-10');
    const row = buildTableView(closed, TODAY, 2, '2026-10')
      .blocks.flatMap((b) => b.rows)
      .find((r) => r.special === 'untracked')!;
    expect(row.values[0]).toBe(monthSummary(closed, '2026-10').actual.untracked);
  });
});
