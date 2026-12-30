import {
  addDays,
  addMonths,
  aheadOfMonth,
  asOf,
  datesInPeriod,
  lastDayOf,
  monthOn,
  monthStart,
  periodOf,
  monthlyTable,
  monthOf,
  payOf,
  startingPay,
  varies,
  livingNow,
  type BudgetData,
  type Checkpoint,
  type Day,
  type Item,
  type Income,
  type Month,
  type MonthStart,
  type MonthStatus,
} from '../../../engine';

export type CellStatus = 'planned' | 'actual' | 'closed';
export type BlockId = 'fixed' | 'savings' | 'income';

/** What is written under a row label ("le 5", "remboursement", ...): the screen turns it into text. */
export type RowSub =
  | { kind: 'day'; day: number }
  | { kind: 'date'; date: Day }
  /** An income without a fixed day; `day` is the latest one. */
  | { kind: 'range'; from: number; day: number; incomeId: string }
  /** That income, in the only month shown, on the day it arrived. */
  | { kind: 'arrived'; date: Day; day: number; incomeId: string }
  /** Paid with an income, planned on `day`. */
  | { kind: 'pay'; day: number; salary: boolean; incomeId: string }
  | { kind: 'reimbursement' }
  | { kind: 'none' };

export interface TableRow {
  key: string;
  /** Item or income id (the engine's reimbursement ids are resolved to the item id). */
  id: string;
  /** Text to show; absent when the screen must build it (reimbursement of an item). */
  label?: string;
  special?: 'reimbursement';
  /** The label of the item a reimbursement refers to. */
  of?: string;
  /** The category of a charge. */
  category?: string;
  sub: RowSub;
  /** One amount per column (positive minor units; the block gives the direction). */
  values: number[];
  /** How each amount is drawn: planned until its day has passed or a real amount was typed. */
  statuses: CellStatus[];
  /** Where a tap on a cell leads: the item form for that month, or the income form. */
  target: (month: Month) => string;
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
  /** Its first day has come. */
  begun: boolean;
  start: MonthStart;
  /** The eve of the next month, estimated as long as that month is. */
  end: MonthStart;
}

/**
 * The balance a month starts with, i.e. the balance on the last day of the month before.
 * - `entered`: a balance was entered on that day;
 * - `estimated`: the day has passed but no balance was entered on it, so GIGI worked it out from the others;
 * - `computed`: the closing balance of the month before (day to come, or closed month).
 *
 * A month to come lives on its own income: what is left of the month before is not carried over, so it has no value.
 */
export interface OpeningCell {
  value: number | undefined;
  /** What the bank balance of that evening holds of other months (see `aheadOfMonth`): `value` leaves it out. */
  ahead: number;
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
  /** The months start when the main income arrives, not on a fixed day. */
  startsWithPay: boolean;
  blocks: TableBlock[];
  /** Items with no line in the displayed months (ended, past one-off, yearly beyond the window): still reachable. */
  unlisted: { id: string; label: string }[];
  /** Every column adds up: `openings` (when shown) + `incomes` - `charges` - `savings` + `gaps` - `kept` = `left`. */
  openings: OpeningCell[];
  incomes: number[];
  charges: number[];
  savings: number[];
  /**
   * What the lines above do not explain in the month being lived, once compared with the last entered balance: the
   * day-to-day spending (negative), or an opening balance or an amount that is wrong (positive). 0 in other months.
   */
  gaps: number[];
  /** The last entered balance, which `gaps` come from. */
  balance?: { date: Day; amount: number };
  /** What the home screen sets aside: the minimum balance, and what is due after the month but before the next pay. */
  kept: number[];
  /** What each month leaves to live on: for the month being lived, the figure of the home screen. */
  left: number[];
}

const cellStatusOf = (s: MonthStatus): CellStatus =>
  s === 'closed' ? 'closed' : s === 'planned' ? 'planned' : 'actual';

const REIMBURSEMENT = 'reimbursement:';

function subOf(
  data: BudgetData,
  item: Item | undefined,
  income: Income | undefined,
  line: { id: string },
): RowSub {
  if (line.id.startsWith(REIMBURSEMENT)) return { kind: 'reimbursement' };
  if (item) {
    if (item.type === 'one-off' || item.periodicity === 'one-off')
      return { kind: 'date', date: item.start };
    const pay = payOf(data, item);
    if (pay?.dayOfMonth !== undefined)
      return {
        kind: 'pay',
        day: pay.dayOfMonth,
        salary: pay.type === 'base',
        incomeId: pay.id,
      };
    if (item.dayOfMonth !== undefined) return { kind: 'day', day: item.dayOfMonth };
  }
  if (income && varies(income))
    return {
      kind: 'range',
      from: income.earliestDay!,
      day: income.dayOfMonth!,
      incomeId: income.id,
    };
  if (income?.dayOfMonth !== undefined) return { kind: 'day', day: income.dayOfMonth };
  return { kind: 'none' };
}

function openingOf(
  data: BudgetData,
  today: Day,
  month: Month,
  value: number | undefined,
): OpeningCell {
  const previous = addMonths(month, -1);
  const date = lastDayOf(data, previous);
  const isClosed = (m: Month) => data.closedMonths.some((c) => c.month === m);
  const checkpoint = data.checkpoints.find((c) => c.date === date);
  const editable = date <= today && !isClosed(month);
  return {
    value,
    ahead: aheadOfMonth(data, previous),
    date,
    editable,
    state: checkpoint ? 'entered' : editable && !isClosed(previous) ? 'estimated' : 'computed',
    ...(checkpoint ? { checkpoint } : {}),
  };
}

const encode = (id: string) => encodeURIComponent(id);

/**
 * The monthly table as the screen draws it: three blocks and the totals. The figures come from the
 * engine's `monthlyTable` (items, actual amounts, closed months). Variable items, kept from older versions, are left out.
 */
export function buildTableView(
  stored: BudgetData,
  today: Day,
  count = 12,
  start?: Month,
): TableView {
  const data = asOf(stored, today);
  const startDay = data.budget.periodStartDay;
  const current = monthOn(data, today);
  const from = start ?? current;
  const table = monthlyTable(data, from, count);
  const items = new Map(data.items.map((i) => [i.id, i]));
  const incomes = new Map(data.incomes.map((i) => [i.id, i]));

  const hasActual = new Set(data.actuals.map((a) => `${a.itemId}|${a.month}`));
  // A closed or future month is drawn as such. In the other months an amount is real once its day has passed.
  const statusesOf = (sub: RowSub, id: string) =>
    table.months.map((m): CellStatus => {
      const status = cellStatusOf(m.status);
      if (status === 'closed') return status;
      // A real amount shows as such even in a month to come: it is a typed amount, not a forecast.
      if (hasActual.has(`${id}|${m.month}`)) return 'actual';
      const dueDates = 'day' in sub ? datesInPeriod(m.month, sub.day, startDay) : [];
      if ('incomeId' in sub) {
        // Known once the income has arrived, whatever its latest date; never while it is late.
        const arrivals = (data.arrivals ?? []).filter(
          (a) => a.incomeId === sub.incomeId && dueDates.some((x) => monthOf(x) === a.month),
        );
        if (arrivals.length > 0)
          return arrivals.some((a) => a.expected || a.waiting?.includes(id)) ? 'planned' : 'actual';
      }
      if (status !== 'actual') return status;
      if (m.status === 'current' && 'day' in sub)
        return dueDates.every((x) => x < today) ? 'actual' : 'planned';
      if (sub.kind === 'date') return sub.date < today ? 'actual' : 'planned';
      return 'actual';
    });

  const rows: Record<BlockId, TableRow[]> = { fixed: [], savings: [], income: [] };
  const listed = new Set<string>();
  for (const line of table.lines) {
    // Closed months of older versions still have lines for variable items.
    if (line.block === 'variable') continue;
    const reimbursement = line.id.startsWith(REIMBURSEMENT);
    const itemId = reimbursement ? line.id.slice(REIMBURSEMENT.length) : line.id;
    // The block says what a line is: an income and an item may share an identifier.
    const item = line.block === 'income' && !reimbursement ? undefined : items.get(itemId);
    const income = line.block === 'income' && !reimbursement ? incomes.get(itemId) : undefined;
    if (item) listed.add(item.id);
    const row: TableRow = {
      key: `${line.block}|${line.id}`,
      id: itemId,
      sub: subOf(data, item, income, line),
      values: line.values,
      statuses: [],
      target:
        line.block === 'income' && !reimbursement
          ? () => `/settings/incomes/${encode(itemId)}?back=table`
          : reimbursement
            ? () => `/items/${encode(itemId)}`
            : (month) => `/items/${encode(itemId)}?month=${month}`,
    };
    row.statuses = statusesOf(row.sub, itemId);
    // A row speaks of every month shown: the real day is only told when there is a single one.
    if (row.sub.kind === 'range' && count === 1) {
      const { day, incomeId } = row.sub;
      const due = datesInPeriod(from, day, startDay).map(monthOf);
      const arrival = data.arrivals?.find(
        (a) => a.incomeId === incomeId && !a.expected && due.includes(a.month),
      );
      if (arrival) row.sub = { kind: 'arrived', date: arrival.date, day, incomeId };
    }
    if (reimbursement) {
      row.special = 'reimbursement';
      row.of = item?.label ?? line.label.replace(/^[^·]*·\s*/, '');
    } else row.label = item?.label ?? income?.label ?? line.label;
    const category = reimbursement ? '' : (item?.category.trim() ?? '');
    if (category !== '') row.category = category;
    // The engine counts savings with the fixed charges but not in their total: they get a block of their own.
    rows[item?.type === 'savings' && line.block === 'fixed' ? 'savings' : line.block].push(row);
  }
  // Charges and incomes in the order of the month (day of the month), then by label.
  const dayOf = (r: TableRow) => ('day' in r.sub ? r.sub.day : r.sub.kind === 'date' ? 40 : 99);
  const byDay = (a: TableRow, b: TableRow) =>
    dayOf(a) - dayOf(b) || (a.label ?? a.of ?? '').localeCompare(b.label ?? b.of ?? '', 'fr');
  rows.fixed.sort(byDay);
  rows.savings.sort(byDay);
  rows.income.sort(byDay);

  // The current month and the ones before start with a real balance. So does the month the next pay ends, when the
  // pay after it opens the next month: it is still paid by that balance. Without any pay, every month is.
  const now = livingNow(stored, today);
  // The month the home screen speaks of, when it ends with the next pay.
  const lived =
    now?.nextDue !== undefined && periodOf(now.nextDue, startDay) === addMonths(now.month, 1)
      ? now.month
      : undefined;
  const lastOpening =
    lived !== undefined
      ? lived
      : now && now.nextDue === undefined
        ? periodOf(now.until, startDay)
        : current;
  const openings = table.months.map((m) =>
    openingOf(
      data,
      today,
      m.month,
      m.month <= current || m.month <= lastOpening ? m.summary.opening : undefined,
    ),
  );

  const planned = table.months.map(
    ({ summary: s }, i) => (openings[i]!.value ?? 0) + s.income - s.fixedCharges - s.savings,
  );
  // One truth: the month being lived ends on what the last entered balance says, like the home screen.
  const gaps = table.months.map((m, i) =>
    now && m.status !== 'closed' && m.month >= current && (m.month === current || m.month === lived)
      ? m.summary.closingBalance - planned[i]!
      : 0,
  );
  const kept = table.months.map((m) =>
    now && m.status !== 'closed' && m.month === lived && m.month >= current
      ? m.summary.closingBalance - now.left
      : 0,
  );

  const endOf = (month: Month): MonthStart => {
    const next = monthStart(stored, addMonths(month, 1), today);
    return { ...next, date: addDays(next.date, -1) };
  };

  const blocks: TableBlock[] = (['fixed', 'savings', 'income'] as const)
    .map((id) => ({ id, rows: rows[id] }))
    .filter((b) => b.rows.length > 0);

  return {
    columns: table.months.map((m) => ({
      month: m.month,
      status: m.status,
      cellStatus: cellStatusOf(m.status),
      isToday: m.month === current,
      begun: m.month <= current,
      start: monthStart(stored, m.month, today),
      end: endOf(m.month),
    })),
    startsWithPay: startingPay(data) !== undefined,
    blocks,
    unlisted: data.items
      .filter((i) => i.type !== 'variable' && !listed.has(i.id))
      .map((i) => ({ id: i.id, label: i.label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    openings,
    incomes: table.months.map((m) => m.summary.income),
    charges: table.months.map((m) => m.summary.fixedCharges),
    savings: table.months.map((m) => m.summary.savings),
    gaps,
    ...(now ? { balance: now.balance } : {}),
    kept,
    left: planned.map((x, i) => x + gaps[i]! - kept[i]!),
  };
}

/** A line of a block: a row, or the total of a category followed by its rows. */
export type TableEntry =
  | {
      kind: 'row';
      key: string;
      row: TableRow;
      /** Under the total of its category. */
      child: boolean;
      /** The category to write beside the row: it is alone in it, so there is no line for the category. */
      category?: string;
    }
  | {
      kind: 'category';
      key: string;
      category: string;
      count: number;
      /** The sum of its rows, one per column. */
      values: number[];
      open: boolean;
    };

/** "Logement" and "logement " are the same category. */
export const categoryKey = (category: string): string => category.trim().toLocaleLowerCase('fr');

export const plainEntries = (rows: TableRow[]): TableEntry[] =>
  rows.map((row) => ({ kind: 'row', key: row.key, row, child: false }));

/**
 * The rows gathered by category, in the order they come in: first the categories with several rows, each with its
 * total, then the rows that are alone in theirs. The rows of a folded category are left out; its total stays.
 */
export function categoryEntries(
  rows: TableRow[],
  isFolded: (key: string) => boolean = () => false,
): TableEntry[] {
  const groups = new Map<string, TableRow[]>();
  for (const row of rows) {
    if (row.category === undefined) continue;
    const key = categoryKey(row.category);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const entries: TableEntry[] = [];
  for (const [key, members] of groups) {
    if (members.length < 2) continue;
    const open = !isFolded(key);
    entries.push({
      kind: 'category',
      key: `category|${key}`,
      category: members[0]!.category!,
      count: members.length,
      values: members[0]!.values.map((_, i) =>
        members.reduce((sum, r) => sum + (r.values[i] ?? 0), 0),
      ),
      open,
    });
    if (open)
      entries.push(
        ...members.map((row): TableEntry => ({ kind: 'row', key: row.key, row, child: true })),
      );
  }
  for (const row of rows) {
    if (row.category !== undefined && groups.get(categoryKey(row.category))!.length > 1) continue;
    entries.push({
      kind: 'row',
      key: row.key,
      row,
      child: false,
      ...(row.category === undefined ? {} : { category: row.category }),
    });
  }
  return entries;
}

/** The items that show under the charges of the table, the only ones gathered by category. */
export const isCharge = (item: Item): boolean =>
  item.type !== 'variable' && item.type !== 'savings';

/** Whether a category gathers several charges: otherwise there is nothing to group. */
export function hasSharedCategory(items: Item[]): boolean {
  const seen = new Set<string>();
  for (const item of items) {
    if (!isCharge(item) || item.category.trim() === '') continue;
    const key = categoryKey(item.category);
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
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
export function windowBounds(startMonth: Month, current: Month): { min: Month; max: Month } {
  const upper = addMonths(current, WINDOW_MAX_AHEAD);
  return { min: startMonth, max: upper < startMonth ? startMonth : upper };
}

export function clampWindowStart(requested: Month, startMonth: Month, current: Month): Month {
  const { min, max } = windowBounds(startMonth, current);
  return requested < min ? min : requested > max ? max : requested;
}

/** First month of the window: the current month without a valid `?from=`, otherwise the clamped value. */
export function windowStart(param: string | undefined, startMonth: Month, current: Month): Month {
  const requested = parseFromParam(param);
  return requested === undefined ? current : clampWindowStart(requested, startMonth, current);
}

/** The window moved by `months` (negative: earlier), kept inside the bounds. */
export function shiftWindowStart(
  from: Month,
  months: number,
  startMonth: Month,
  current: Month,
): Month {
  return clampWindowStart(addMonths(from, months), startMonth, current);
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
