import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { closeMonth, monthSummary, type BudgetData } from '../../../../src/engine';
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
  it('rest to live of the month is opening + income − spending − savings (engine leftToLive)', () => {
    view.rests.forEach((rest, i) => {
      expect(rest).toBe(monthSummary(d, view.columns[i]!.month).actual.leftToLive);
    });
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
  it('without provision there is no untracked row', () => {
    const none: BudgetData = { ...d, budget: { ...d.budget, provisionEnabled: false } };
    const rows = buildTableView(none, TODAY, 2).blocks.flatMap((b) => b.rows);
    expect(rows.some((r) => r.special === 'untracked')).toBe(false);
  });
  it('leads a cell to the item form of that month, an income to its own form', () => {
    expect(view.blocks[0]!.rows[0]!.target!('2026-12')).toBe('/items/rent?month=2026-12');
    expect(view.blocks[2]!.rows[0]!.target!('2026-12')).toBe('/settings/incomes/salary');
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
  it('shows a negative rest with the sign kept in the data', () => {
    const poor: BudgetData = { ...d, incomes: [] };
    const v = buildTableView(poor, TODAY, 3);
    expect(v.rests.some((r) => r < 0)).toBe(true);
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

  it('the table shows the frozen amount spent in the untracked row of a closed month, and the total follows', () => {
    const closed = closeMonthOf(withEnvelope(150000), '2026-10');
    const view = buildTableView(closed, TODAY, 3, '2026-10');
    const row = view.blocks.flatMap((b) => b.rows).find((r) => r.special === 'untracked')!;
    expect(row.values[0]).toBe(52800);
    const summary = monthSummary(closed, '2026-10').actual;
    expect(view.totals[0]).toBe(summary.fixedCharges + summary.variableSpending + 52800);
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
