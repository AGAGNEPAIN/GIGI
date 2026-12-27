import {
  addMonths,
  datesInPeriod,
  periodEnd,
  periodOf,
  monthlyTable,
  savingsDeposits,
  type BudgetData,
  type Checkpoint,
  type Day,
  type Item,
  type Income,
  type Month,
  type MonthStatus,
} from '../../../engine';

export type CellStatus = 'planned' | 'actual' | 'closed';
export type BlockId = 'fixed' | 'savings' | 'variable' | 'income';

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
  /**
   * How each amount is drawn: the column's status, except that a variable item or the untracked estimate stays
   * "planned" in a month that is not closed until a real amount replaces it (at closing, or typed in the item form).
   */
  statuses: CellStatus[];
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

/**
 * The balance a month starts with, i.e. the balance on the last day of the month before.
 * - `entered`: a balance was entered on that day;
 * - `estimated`: the day has passed but no balance was entered on it, so GIGI worked it out from the others;
 * - `computed`: the closing balance of the month before (day to come, or closed month).
 */
export interface OpeningCell {
  value: number;
  state: 'entered' | 'estimated' | 'computed';
  /** The day a balance typed in this cell is dated. */
  date: Day;
  /** A balance cannot be dated in the future, and a closed month is frozen. */
  editable: boolean;
  /** The balance entered on that day, if any. */
  checkpoint?: Checkpoint;
}

export interface TableView {
  columns: TableColumn[];
  blocks: TableBlock[];
  /** Items with no line in the displayed months (ended, past one-off, yearly beyond the window): still reachable. */
  unlisted: { id: string; label: string }[];
  /** Total of the expenses of each month: charges, variable spending and the untracked estimate (savings are not expenses: they have their own block). */
  totals: number[];
  /** An adjustable deposit shown in these months is lower than its default amount. */
  savingsLowered: boolean;
  /**
   * The balance of each month. Every column adds up:
   * `openings` + `incomes` - `totals` - `savings` = `closings`.
   */
  openings: OpeningCell[];
  incomes: number[];
  savings: number[];
  closings: number[];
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

function openingOf(data: BudgetData, today: Day, month: Month, value: number): OpeningCell {
  const previous = addMonths(month, -1);
  const date = periodEnd(previous, data.budget.periodStartDay);
  const isClosed = (m: Month) => data.closedMonths.some((c) => c.month === m);
  const checkpoint = data.checkpoints.find((c) => c.date === date);
  const editable = date <= today && !isClosed(month);
  return {
    value,
    date,
    editable,
    state: checkpoint ? 'entered' : editable && !isClosed(previous) ? 'estimated' : 'computed',
    ...(checkpoint ? { checkpoint } : {}),
  };
}

const encode = (id: string) => encodeURIComponent(id);

/**
 * The monthly table as the screen draws it: three blocks, the untracked estimate, the totals. Everything comes from
 * the engine's `monthlyTable` (items, actual amounts, closed months): nothing is computed from the raw items here
 * except labels and sorting.
 */
export function buildTableView(data: BudgetData, today: Day, count = 12, start?: Month): TableView {
  const startDay = data.budget.periodStartDay;
  const from = start ?? periodOf(today, startDay);
  const table = monthlyTable(data, from, count);
  const items = new Map(data.items.map((i) => [i.id, i]));
  const incomes = new Map(data.incomes.map((i) => [i.id, i]));

  const hasActual = new Set(data.actuals.map((a) => `${a.itemId}|${a.month}`));
  // How each amount is drawn. A closed or future month is drawn as such. In the other months an amount is real once
  // its day has passed; a variable item and the untracked estimate stay planned until a real amount replaces them.
  const statusesOf = (sub: RowSub, id: string, special?: 'untracked' | 'reimbursement') =>
    table.months.map((m): CellStatus => {
      const status = cellStatusOf(m.status);
      if (status === 'closed') return status;
      // A real amount shows as such even in a month to come: it is a typed amount, not a forecast.
      if (special === undefined && hasActual.has(`${id}|${m.month}`)) return 'actual';
      if (status !== 'actual') return status;
      if (special === 'untracked') return 'planned';
      if (sub.kind === 'variable') return 'planned';
      if (m.status === 'current' && sub.kind === 'day')
        return datesInPeriod(m.month, sub.day, startDay).every((x) => x < today)
          ? 'actual'
          : 'planned';
      if (sub.kind === 'date') return sub.date < today ? 'actual' : 'planned';
      return 'actual';
    });

  const rows: Record<BlockId, TableRow[]> = { fixed: [], savings: [], variable: [], income: [] };
  const listed = new Set<string>();
  for (const line of table.lines) {
    const reimbursement = line.id.startsWith(REIMBURSEMENT);
    const itemId = reimbursement ? line.id.slice(REIMBURSEMENT.length) : line.id;
    // The block says what a line is: an income and an item may share an identifier.
    const item = line.block === 'income' && !reimbursement ? undefined : items.get(itemId);
    const income = line.block === 'income' && !reimbursement ? incomes.get(itemId) : undefined;
    if (item) listed.add(item.id);
    const row: TableRow = {
      key: `${line.block}|${line.id}`,
      id: itemId,
      sub: subOf(item, income, line),
      values: line.values,
      statuses: [],
    };
    row.statuses = statusesOf(row.sub, itemId);
    if (reimbursement) {
      row.special = 'reimbursement';
      row.of = item?.label ?? line.label.replace(/^[^·]*·\s*/, '');
    } else row.label = item?.label ?? income?.label ?? line.label;
    row.target =
      line.block === 'income' && !reimbursement
        ? () => `/settings/incomes/${encode(itemId)}?back=table`
        : reimbursement
          ? () => `/items/${encode(itemId)}`
          : (month) => `/items/${encode(itemId)}?month=${month}`;
    // The engine counts savings with the fixed charges but not in their total: they get a block of their own.
    rows[item?.type === 'savings' && line.block === 'fixed' ? 'savings' : line.block].push(row);
  }
  // Charges and incomes in the order of the month (day of the month), then by label.
  const dayOf = (r: TableRow) =>
    r.sub.kind === 'day' ? r.sub.day : r.sub.kind === 'date' ? 40 : 99;
  const byDay = (a: TableRow, b: TableRow) =>
    dayOf(a) - dayOf(b) || (a.label ?? a.of ?? '').localeCompare(b.label ?? b.of ?? '', 'fr');
  rows.fixed.sort(byDay);
  rows.savings.sort(byDay);
  rows.income.sort(byDay);

  // What no item explains between the two balances of the month. It is shown whenever it is not zero, even without a
  // provision: hidden, the column would not add up.
  const untracked = table.months.map((m) => m.summary.untracked);
  if (untracked.some((v) => v !== 0))
    rows.variable.push({
      key: 'untracked',
      id: 'untracked',
      special: 'untracked',
      sub: { kind: 'estimate' },
      values: untracked,
      statuses: statusesOf({ kind: 'estimate' }, 'untracked', 'untracked'),
    });

  const blocks: TableBlock[] = (['fixed', 'savings', 'variable', 'income'] as const)
    .map((id) => ({ id, rows: rows[id] }))
    .filter((b) => b.rows.length > 0);

  return {
    columns: table.months.map((m) => ({
      month: m.month,
      status: m.status,
      cellStatus: cellStatusOf(m.status),
      isToday: m.month === periodOf(today, startDay),
    })),
    blocks,
    unlisted: data.items
      .filter((i) => !listed.has(i.id))
      .map((i) => ({ id: i.id, label: i.label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    totals: table.months.map(
      (m, i) => m.summary.fixedCharges + m.summary.variableSpending + untracked[i]!,
    ),
    openings: table.months.map((m) => openingOf(data, today, m.month, m.summary.opening)),
    incomes: table.months.map((m) => m.summary.income),
    savings: table.months.map((m) => m.summary.savings),
    closings: table.months.map((m) => m.summary.closingBalance),
    savingsLowered: savingsDeposits(data, periodEnd(addMonths(from, count - 1), startDay)).some(
      (x) => x.amount < x.planned && periodOf(x.date, startDay) >= from,
    ),
  };
}

/** Number of months shown, and how far the arrows move the window. */
export const WINDOW_MONTHS = 12;
export const WINDOW_STEP = 6;
/** The window may start at most this many months after the current month. */
export const WINDOW_MAX_AHEAD = 12;

/** A `?from=` value when it is a real month ("2026-11"), otherwise undefined. */
export function parseFromParam(value: string | undefined): Month | undefined {
  return value !== undefined && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
    ? (value as Month)
    : undefined;
}

/** Earliest and latest first month of the window: the budget's first month, and the current month plus a year. */
export function windowBounds(
  startMonth: Month,
  today: Day,
  periodStartDay = 1,
): { min: Month; max: Month } {
  const upper = addMonths(periodOf(today, periodStartDay), WINDOW_MAX_AHEAD);
  return { min: startMonth, max: upper < startMonth ? startMonth : upper };
}

export function clampWindowStart(
  requested: Month,
  startMonth: Month,
  today: Day,
  periodStartDay = 1,
): Month {
  const { min, max } = windowBounds(startMonth, today, periodStartDay);
  return requested < min ? min : requested > max ? max : requested;
}

/** First month of the window: the current month without a valid `?from=`, otherwise the clamped value. */
export function windowStart(
  param: string | undefined,
  startMonth: Month,
  today: Day,
  periodStartDay = 1,
): Month {
  const requested = parseFromParam(param);
  return requested === undefined
    ? periodOf(today, periodStartDay)
    : clampWindowStart(requested, startMonth, today, periodStartDay);
}

/** The window moved by `months` (negative: earlier), kept inside the bounds. */
export function shiftWindowStart(
  from: Month,
  months: number,
  startMonth: Month,
  today: Day,
  periodStartDay = 1,
): Month {
  return clampWindowStart(addMonths(from, months), startMonth, today, periodStartDay);
}

export interface YearBand {
  year: string;
  /** Index of its first column and number of columns. */
  from: number;
  span: number;
}

/** Runs of columns of the same year: the first column starts a band, and so does every January. */
export function yearBands(months: Month[]): YearBand[] {
  const bands: YearBand[] = [];
  months.forEach((m, i) => {
    const year = m.slice(0, 4);
    const last = bands[bands.length - 1];
    if (last && last.year === year) last.span += 1;
    else bands.push({ year, from: i, span: 1 });
  });
  return bands;
}
