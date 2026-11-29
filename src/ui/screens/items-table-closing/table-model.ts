import {
  monthOf,
  monthlyTable,
  type BudgetData,
  type Day,
  type Item,
  type Income,
  type Month,
  type MonthStatus,
} from '../../../engine';

export type CellStatus = 'planned' | 'actual' | 'closed';
export type BlockId = 'fixed' | 'variable' | 'income';

/** What is written under a row label ("le 5", "variable", ...): the screen turns it into text. */
export type RowSub =
  | { kind: 'day'; day: number }
  | { kind: 'date'; date: Day }
  | { kind: 'variable' }
  | { kind: 'estimate' }
  | { kind: 'reimbursement' }
  | { kind: 'none' };

export interface TableRow {
  key: string;
  /** Item or income id (the engine's reimbursement ids are resolved to the item id). */
  id: string;
  /** Text to show; absent when the screen must build it ("untracked", reimbursement of an item). */
  label?: string;
  special?: 'untracked' | 'reimbursement';
  /** The label of the item a reimbursement refers to. */
  of?: string;
  sub: RowSub;
  /** One amount per column (positive minor units; the block gives the direction). */
  values: number[];
  /** Where a tap on a cell leads: the item form for that month, or the income form. */
  target?: (month: Month) => string;
}

export interface TableBlock {
  id: BlockId;
  rows: TableRow[];
}

export interface TableColumn {
  month: Month;
  status: MonthStatus;
  cellStatus: CellStatus;
  /** The month of "today" (badge "En cours"). */
  isToday: boolean;
}

export interface TableView {
  columns: TableColumn[];
  blocks: TableBlock[];
  /** Total of the expenses of each month: charges, variable spending and the untracked estimate (savings are not expenses). */
  totals: number[];
  /** What is left at the end of each month (closing balance, so that it includes the opening balance and the savings). */
  rests: number[];
}

const cellStatusOf = (s: MonthStatus): CellStatus =>
  s === 'closed' ? 'closed' : s === 'planned' ? 'planned' : 'actual';

const REIMBURSEMENT = 'reimbursement:';

function subOf(item: Item | undefined, income: Income | undefined, line: { id: string }): RowSub {
  if (line.id.startsWith(REIMBURSEMENT)) return { kind: 'reimbursement' };
  if (item) {
    if (item.type === 'variable') return { kind: 'variable' };
    if (item.type === 'one-off' || item.periodicity === 'one-off')
      return { kind: 'date', date: item.start };
    if (item.dayOfMonth !== undefined) return { kind: 'day', day: item.dayOfMonth };
  }
  if (income?.dayOfMonth !== undefined) return { kind: 'day', day: income.dayOfMonth };
  return { kind: 'none' };
}

const encode = (id: string) => encodeURIComponent(id);

/**
 * The monthly table as the screen draws it: three blocks, the untracked estimate, the totals. Everything comes from
 * the engine's `monthlyTable` (items, actual amounts, closed months): nothing is computed from the raw items here
 * except labels and sorting.
 */
export function buildTableView(data: BudgetData, today: Day, count = 12): TableView {
  const from = monthOf(today);
  const table = monthlyTable(data, from, count);
  const items = new Map(data.items.map((i) => [i.id, i]));
  const incomes = new Map(data.incomes.map((i) => [i.id, i]));

  const rows: Record<BlockId, TableRow[]> = { fixed: [], variable: [], income: [] };
  for (const line of table.lines) {
    const reimbursement = line.id.startsWith(REIMBURSEMENT);
    const itemId = reimbursement ? line.id.slice(REIMBURSEMENT.length) : line.id;
    const item = items.get(itemId);
    const income = incomes.get(itemId);
    const row: TableRow = {
      key: `${line.block}|${line.id}`,
      id: itemId,
      sub: subOf(item, income, line),
      values: line.values,
    };
    if (reimbursement) {
      row.special = 'reimbursement';
      row.of = item?.label ?? line.label.replace(/^[^·]*·\s*/, '');
    } else row.label = item?.label ?? income?.label ?? line.label;
    row.target =
      line.block === 'income' && !reimbursement
        ? () => `/settings/incomes/${encode(itemId)}`
        : reimbursement
          ? () => `/items/${encode(itemId)}`
          : (month) => `/items/${encode(itemId)}?month=${month}`;
    rows[line.block].push(row);
  }
  // Charges and incomes in the order of the month (day of the month), then by label.
  const dayOf = (r: TableRow) =>
    r.sub.kind === 'day' ? r.sub.day : r.sub.kind === 'date' ? 40 : 99;
  const byDay = (a: TableRow, b: TableRow) =>
    dayOf(a) - dayOf(b) || (a.label ?? a.of ?? '').localeCompare(b.label ?? b.of ?? '', 'fr');
  rows.fixed.sort(byDay);
  rows.income.sort(byDay);

  const untracked = table.months.map((m) => m.summary.untracked);
  if (data.budget.provisionEnabled && untracked.some((v) => v !== 0))
    rows.variable.push({
      key: 'untracked',
      id: 'untracked',
      special: 'untracked',
      sub: { kind: 'estimate' },
      values: untracked,
    });

  const blocks: TableBlock[] = (['fixed', 'variable', 'income'] as const)
    .map((id) => ({ id, rows: rows[id] }))
    .filter((b) => b.rows.length > 0);

  return {
    columns: table.months.map((m) => ({
      month: m.month,
      status: m.status,
      cellStatus: cellStatusOf(m.status),
      isToday: m.month === from,
    })),
    blocks,
    totals: table.months.map(
      (m) => m.summary.fixedCharges + m.summary.variableSpending + m.summary.untracked,
    ),
    rests: table.months.map((m) => m.summary.closingBalance),
  };
}
