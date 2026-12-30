import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { balanceAt, closeMonth, monthSummary, type BudgetData } from '../../../../src/engine';
import {
  closeMonthOf,
  closingView,
  defaultClosingMonth,
  isClosed,
  isValidMonth,
  reopenMonthOf,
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
  it('lists the charges by day, then the incomes; the variable items of older budgets are left out', () => {
    expect(view.blocks.map((b) => b.id)).toEqual(['fixed', 'income']);
    expect(view.blocks[0]!.rows.map((r) => r.label)).toEqual([
      'Loyer ou crédit',
      'Électricité',
      'Internet',
      'Assurance auto',
      'Abonnements',
    ]);
    expect(view.blocks[1]!.rows.map((r) => r.label)).toEqual(['Salaire']);
    expect(view.unlisted).toEqual([]);
  });
  it('writes "le 5" style hints from the item day', () => {
    expect(view.blocks[0]!.rows[0]!.sub).toEqual({ kind: 'day', day: 5 });
    expect(view.blocks[1]!.rows[0]!.sub).toEqual({ kind: 'day', day: 28 });
  });
  it('shows the engine amounts: rent 800, salary 2 400', () => {
    expect(view.blocks[0]!.rows[0]!.values).toEqual([80000, 80000, 80000, 80000]);
    expect(view.blocks[1]!.rows[0]!.values[0]).toBe(240000);
  });
  it('the months to come live on their own income: no opening, the same amount left', () => {
    expect(view.openings.map((o) => o.value !== undefined)).toEqual([true, false, false, false]);
    expect(view.left.slice(1)).toEqual([141500, 141500, 141500]);
  });
  const expectColumnsToAddUp = (v: ReturnType<typeof buildTableView>) =>
    v.left.forEach((left, i) => {
      const planned = (v.openings[i]!.value ?? 0) + v.incomes[i]! - v.charges[i]! - v.savings[i]!;
      expect(planned + v.gaps[i]! - v.kept[i]!).toBe(left);
      const total = (id: string) =>
        v.blocks
          .filter((b) => b.id === id)
          .flatMap((b) => b.rows)
          .reduce((s, r) => s + r.values[i]!, 0);
      expect([total('income'), total('fixed'), total('savings')]).toEqual([
        v.incomes[i],
        v.charges[i],
        v.savings[i],
      ]);
    });
  it('every column adds up: opening + incomes − charges − savings + gap − kept = left', () => {
    expectColumnsToAddUp(view);
    const savings = upsertItem(d, {
      ...d.items[0]!,
      id: 'trip',
      label: 'Voyage',
      type: 'savings',
      dayOfMonth: 20,
    });
    const v = buildTableView(savings, TODAY, 4);
    expect(v.savings.every((x) => x > 0)).toBe(true);
    expectColumnsToAddUp(v);
    expectColumnsToAddUp(buildTableView(closeMonth(d, '2026-11'), TODAY, 4));
    expectColumnsToAddUp(
      buildTableView(upsertItem(d, d.items[0]!, { month: '2026-11', amount: 81000 }), TODAY, 4),
    );
  });
  it('a real amount changes what its month leaves, and no other month', () => {
    const rent = d.items.find((i) => i.id === 'rent')!;
    const v = buildTableView(upsertItem(d, rent, { month: '2026-12', amount: 90000 }), TODAY, 4);
    expectColumnsToAddUp(v);
    expect(v.blocks[0]!.rows[0]!.values).toEqual([80000, 90000, 80000, 80000]);
    expect(v.blocks[0]!.rows[0]!.statuses[1]).toBe('actual');
    expect(v.left.map((x, i) => x - view.left[i]!)).toEqual([0, -10000, 0, 0]);
  });
  it('the month paid by the current balance until its end keeps its opening', () => {
    // The month starts on the pay day: until 27 Dec, December lives on the balance.
    const v = buildTableView({ ...d, budget: { ...d.budget, periodStartDay: 28 } }, TODAY, 3);
    expect(v.columns[0]!.month).toBe('2026-12');
    expect(v.openings.map((o) => o.value !== undefined)).toEqual([true, false, false]);
    expect(v.left[1]).toBe(141500);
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
    // The figures still start from the latest balance.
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
  it('leads a cell to the item form of that month, an income to its own form', () => {
    expect(view.blocks[0]!.rows[0]!.target!('2026-12')).toBe('/items/rent?month=2026-12');
    expect(view.blocks[1]!.rows[0]!.target!('2026-12')).toBe('/settings/incomes/salary?back=table');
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
  it('without income the balance runs through the months, down to a negative amount', () => {
    const v = buildTableView({ ...d, incomes: [] }, TODAY, 3);
    expect(v.left.slice(1)).toEqual([19000, -79500]);
  });
  it('is stable for an empty budget', () => {
    const empty: BudgetData = { ...d, items: [], incomes: [], checkpoints: [] };
    const v = buildTableView(empty, TODAY, 2);
    expect(v.blocks).toEqual([]);
    expect(v.left).toEqual([0, 0]);
  });
});

describe('closing', () => {
  it('offers the month before the current one', () => {
    expect(defaultClosingMonth(d, '2026-11-28')).toBe('2026-10');
    expect(defaultClosingMonth(d, '2026-01-03')).toBe('2025-12');
  });
  it('validates months', () => {
    expect(isValidMonth('2026-10')).toBe(true);
    expect(isValidMonth('2026-13')).toBe(false);
    expect(isValidMonth('abc')).toBe(false);
    expect(isValidMonth(undefined)).toBe(false);
  });
  it('goes from the opening to what was left to live on, then what was really spent', () => {
    const v = closingView(d, '2026-10');
    expect(v.rows.map((r) => r.key)).toEqual([
      'opening',
      'income',
      'fixed',
      'living',
      'daily',
      'final',
    ]);
    const { actual } = monthSummary(d, '2026-10');
    expect(v.rows.map((r) => r.actual)).toEqual([
      actual.opening,
      240000,
      -98500,
      actual.opening + 240000 - 98500,
      -52800,
      actual.closingBalance,
    ]);
    // Nobody plans the day-to-day spending.
    expect(v.rows.slice(4).map((r) => r.planned)).toEqual([undefined, undefined]);
    expect(v.living - v.daily!).toBe(actual.closingBalance);
  });
  it('does not know what was spent until a balance is entered after the month', () => {
    const v = closingView(d, '2026-11');
    expect(v.daily).toBeUndefined();
    expect(v.rows.map((r) => r.key)).toEqual(['opening', 'income', 'fixed', 'living']);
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
  it('actual differs from planned only through real amounts entered on items', () => {
    const none = closingView(d, '2026-10');
    expect(none.gap).toBe(0);
    const power = d.items.find((i) => i.id === 'power')!;
    const v = closingView(upsertItem(d, power, { month: '2026-10', amount: 12200 }), '2026-10');
    expect(v.rows.find((r) => r.key === 'fixed')).toMatchObject({
      planned: -98500,
      actual: -101700,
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
        d.items.find((i) => i.id === 'power')!,
        { month: '2026-10', amount: 12200 },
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

describe('months closed by an older version', () => {
  /** It counted 310 of variable items and an estimate of 200 apart. */
  const older = (): BudgetData => {
    const closed = closeMonthOf(d, '2026-10');
    const m = closed.closedMonths[0]!;
    const frozen = { ...m.actual, variableSpending: 31000, untracked: 20000 };
    m.actual = { ...frozen, closingBalance: frozen.leftToLive - 51000 };
    m.lines.push({ id: 'groceries', label: 'Courses', block: 'variable', amount: 31000 });
    return closed;
  };

  it('the closing adds both up as day-to-day spending', () => {
    const v = closingView(older(), '2026-10');
    expect(v.daily).toBe(51000);
    expect(v.living - v.daily!).toBe(v.actual.closingBalance);
  });

  it('the table leaves its variable lines out and still adds up', () => {
    const v = buildTableView(older(), TODAY, 2, '2026-10');
    expect(v.blocks.map((b) => b.id)).toEqual(['fixed', 'income']);
    expect(v.left[0]).toBe(v.openings[0]!.value! + 240000 - 98500);
  });
});
