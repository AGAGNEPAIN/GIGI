import {
  detectColumns,
  guessColumnsFromData,
  parseAmount,
  parseCsvDetailed,
  buildImportedItems,
  parseMonth,
  type Anomaly,
  type Cell,
  type ColumnMapping,
  type ImportReport,
  type ProposedItem,
  type Table,
} from '../../../../import-export';
import { amountAt, type BudgetData, type Day, type Item, type Month } from '../../../../engine';

/** One sheet of the chosen file. A CSV file is a single sheet; `lines` maps table rows to file lines (CSV only). */
export interface SourceSheet {
  name: string;
  rows: Table;
  lines?: number[];
}

export interface ImportSource {
  fileName: string;
  kind: 'csv' | 'excel';
  sheets: SourceSheet[];
}

/** Reads CSV text. Returns undefined when the file has no row at all. */
export function sourceFromCsv(fileName: string, text: string): ImportSource | undefined {
  const { rows, lines } = parseCsvDetailed(text);
  if (rows.length === 0) return undefined;
  return { fileName, kind: 'csv', sheets: [{ name: fileName, rows, lines }] };
}

/** Wraps the sheets of a spreadsheet; sheets without rows are dropped. Returns undefined when nothing is left. */
export function sourceFromSheets(
  fileName: string,
  sheets: { name: string; rows: Table }[],
): ImportSource | undefined {
  const kept = sheets.filter((s) => s.rows.length > 0);
  return kept.length === 0 ? undefined : { fileName, kind: 'excel', sheets: kept };
}

/** "A", "B", ... "Z", "AA": the column names a spreadsheet user knows. */
export function columnLetter(index: number): string {
  let n = index;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

export function columnCount(rows: Table): number {
  return Math.max(0, ...rows.map((r) => r.length));
}

/** The first row is taken as headers unless one of its cells reads as an amount or a month (then it is data). */
export function looksLikeHeader(rows: Table): boolean {
  const first = rows[0];
  if (!first) return false;
  return !first.some(
    (c) =>
      c !== null &&
      (typeof c === 'number' ||
        c instanceof Date ||
        (typeof c === 'string' && (parseAmount(c) !== undefined || parseMonth(c) !== undefined))),
  );
}

export type MappingBasis = 'headers' | 'content' | 'none';

export interface GuessedMapping {
  mapping: Partial<ColumnMapping>;
  basis: MappingBasis;
}

/** Guesses the columns from the header row when there is one, from the cell contents otherwise. */
export function guessMapping(rows: Table, hasHeader: boolean): GuessedMapping {
  const body = hasHeader ? rows.slice(1) : rows;
  const byHeaders = hasHeader && rows[0] ? detectColumns(rows[0]) : {};
  const content = guessColumnsFromData(body);
  const mapping: Partial<ColumnMapping> = {
    label: byHeaders.label ?? content.label,
    amount: byHeaders.amount ?? content.amount,
    month: byHeaders.month ?? (hasHeader ? undefined : content.month),
  };
  // A column cannot play two roles: the content guess is only used for roles the headers left empty.
  if (mapping.amount === mapping.label) mapping.amount = content.amount;
  if (mapping.amount === mapping.label) mapping.amount = undefined;
  const fromHeaders = byHeaders.label !== undefined || byHeaders.amount !== undefined;
  const complete = mapping.label !== undefined && mapping.amount !== undefined;
  return { mapping, basis: !complete ? 'none' : fromHeaders ? 'headers' : 'content' };
}

/** Both required columns are chosen and they are different columns. */
export function isMappingComplete(m: Partial<ColumnMapping>): m is ColumnMapping {
  return m.label !== undefined && m.amount !== undefined && m.label !== m.amount;
}

export interface PreviewRow {
  label: string;
  amount: string;
  month?: Month;
}

const text = (c: Cell | undefined): string =>
  c === null || c === undefined ? '' : c instanceof Date ? c.toISOString().slice(0, 10) : String(c);

/** The first rows of data as the mapping reads them (for the preview under the column pickers). */
export function previewRows(
  rows: Table,
  mapping: Partial<ColumnMapping>,
  hasHeader: boolean,
  count = 3,
): PreviewRow[] {
  const body = hasHeader ? rows.slice(1) : rows;
  return body.slice(0, count).map((r) => ({
    label: mapping.label === undefined ? '' : text(r[mapping.label]),
    amount: mapping.amount === undefined ? '' : text(r[mapping.amount]),
    month: mapping.month === undefined ? undefined : parseMonth(r[mapping.month]),
  }));
}

/** What the screen needs to show one anomaly: three message keys and their parameters. */
export interface AnomalyView {
  kind: ScreenAnomaly['kind'];
  titleKey: string;
  detailKey: string;
  badgeKey: string;
  /** Colour of the badge: coral for what is probably wrong, yellow for what only needs a look. */
  tone: 'coral' | 'yellow';
  params: Record<string, string | number>;
}

/** A proposed item whose label and amount already exist in the budget (importing it would double it). */
export interface BudgetAnomaly {
  kind: 'in-budget';
  label: string;
  declared: number;
}
export type ScreenAnomaly = Anomaly | BudgetAnomaly;

/** Label as compared between files and items: trimmed, single spaces, lower case. */
export const normLabel = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();
const norm = normLabel;

/**
 * The proposed items already present in the budget under the same normalised label and the same amount (in force
 * today). `ignoreIds` are the items an earlier press of "Importer" stored and left untouched: they are replaced by
 * this import, so they do not count.
 */
export function budgetDuplicates(
  proposed: ProposedItem[],
  items: Item[],
  today: Day,
  ignoreIds: string[] = [],
): BudgetAnomaly[] {
  const ignored = new Set(ignoreIds);
  const existing = items
    .filter((p) => !ignored.has(p.id))
    .map((p) => ({
      label: norm(p.label),
      amount: amountAt(p.versions, today > p.start ? today : p.start),
    }));
  return proposed
    .filter((p) =>
      existing.some((e) => e.label === norm(p.label) && e.amount === Math.abs(p.amount)),
    )
    .map((p) => ({ kind: 'in-budget', label: p.label, declared: Math.abs(p.amount) }));
}

const ORDER: ScreenAnomaly['kind'][] = [
  'high-value',
  'negative-amount',
  'duplicate',
  'in-budget',
  'invalid-amount',
  'missing-label',
  'total-mismatch',
];

/** The anomalies in the order of the screen: values that look wrong first, then duplicates, ignored rows, totals. */
export function sortAnomalies(anomalies: ScreenAnomaly[]): ScreenAnomaly[] {
  return [...anomalies].sort(
    (a, b) =>
      ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) ||
      ((a as Anomaly).row ?? 0) - ((b as Anomaly).row ?? 0),
  );
}

/** Turns an anomaly of the analysis into message keys and parameters. `money` formats minor units for display. */
export function describeAnomaly(
  screenAnomaly: ScreenAnomaly,
  money: (units: number) => string,
): AnomalyView {
  if (screenAnomaly.kind === 'in-budget') {
    return view('in-budget', 'withAmount', 'inBudget.detail', 'inBudget.badge', {
      label: screenAnomaly.label,
      declared: money(screenAnomaly.declared),
    });
  }
  const a = screenAnomaly;
  const params: Record<string, string | number> = {
    label: a.label ?? '',
    row: a.row ?? 0,
    declared: money(a.declared ?? 0),
    computed: money(a.computed ?? 0),
  };
  switch (a.kind) {
    case 'high-value':
      return view(a.kind, 'withAmount', 'highValue.detail', 'highValue.badge', params);
    case 'duplicate':
      return view(
        a.kind,
        'label',
        a.sameAmount ? 'duplicate.detailSame' : 'duplicate.detailDifferent',
        'duplicate.badge',
        params,
      );
    case 'total-mismatch':
      return view(a.kind, 'total', 'totalMismatch.detail', 'totalMismatch.badge', params);
    case 'invalid-amount':
      return view(a.kind, 'label', 'invalidAmount.detail', 'ignored.badge', params);
    case 'missing-label':
      return view(a.kind, 'row', 'missingLabel.detail', 'ignored.badge', params);
    case 'negative-amount':
      return view(a.kind, 'withAmount', 'negative.detail', 'negative.badge', params);
  }
}

function view(
  kind: ScreenAnomaly['kind'],
  title: string,
  detail: string,
  badge: string,
  params: AnomalyView['params'],
): AnomalyView {
  return {
    kind,
    titleKey: `import.anomaly.title.${title}`,
    detailKey: `import.anomaly.${detail}`,
    badgeKey: `import.anomaly.${badge}`,
    tone: kind === 'high-value' || kind === 'negative-amount' ? 'coral' : 'yellow',
    params,
  };
}

/**
 * Index (in `report.items`) of the first proposed item that an anomaly points at, so "Corriger les anomalies
 * d'abord" can open it. Anomalies that name no item (totals, ignored rows) do not count. Undefined when none.
 */
export function firstFlaggedItem(report: ImportReport): number | undefined {
  const flagged = new Set(
    report.anomalies
      .filter(
        (a) =>
          a.label !== undefined && ['high-value', 'duplicate', 'negative-amount'].includes(a.kind),
      )
      .map((a) => a.label!.trim().replace(/\s+/g, ' ').toLowerCase()),
  );
  const i = report.items.findIndex((p) =>
    flagged.has(p.label.trim().replace(/\s+/g, ' ').toLowerCase()),
  );
  return i < 0 ? undefined : i;
}

export interface RemainingStep {
  id: 'balance' | 'income' | 'monthStart';
  done: boolean;
}

/**
 * What an import cannot provide, for the "remaining steps" screen. Without a budget (first launch) nothing is
 * done yet; with one, a step is done when its data exists (a balance checkpoint, an income, the budget itself).
 */
export function remainingSteps(data: BudgetData | undefined): RemainingStep[] {
  return [
    { id: 'balance', done: (data?.checkpoints.length ?? 0) > 0 },
    { id: 'income', done: (data?.incomes.length ?? 0) > 0 },
    { id: 'monthStart', done: data !== undefined },
  ];
}

/** JSON with sorted keys: two items with the same content give the same text whatever their key order. */
export function stable(x: unknown): string {
  return JSON.stringify(x, (_k, v: unknown) =>
    v !== null && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as object).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );
}

/** An item stored by an earlier "import" press: its content then, to tell whether the user changed it since. */
export interface CommittedItem {
  id: string;
  label: string;
  snapshot: string;
}

export interface ImportPlan {
  /** The items of the budget after the import. */
  items: Item[];
  /** The newly added items. */
  built: Item[];
  /** Normalised label -> id of an imported item the user edited: left alone, its proposed twin is not added. */
  kept: Record<string, string>;
}

/**
 * The budget items after importing `proposed`. What an earlier press stored is replaced, but only the items the
 * user has not touched since: an edited or deleted imported item stays as it is (or stays deleted) and the
 * proposed item with the same label is skipped. Every new item gets an explicit day 1 (the file has no day).
 */
export function planImport(
  current: Item[],
  previous: CommittedItem[],
  proposed: ProposedItem[],
  fallbackStart: Day,
): ImportPlan {
  const untouched = new Set<string>();
  const touchedLabels = new Set<string>();
  const kept: Record<string, string> = {};
  for (const c of previous) {
    const item = current.find((p) => p.id === c.id);
    if (item && stable(item) === c.snapshot) untouched.add(c.id);
    else {
      touchedLabels.add(normLabel(c.label));
      if (item) kept[normLabel(c.label)] = item.id;
    }
  }
  const remaining = current.filter((p) => !untouched.has(p.id));
  const wanted = proposed.filter((p) => !touchedLabels.has(normLabel(p.label)));
  const built = buildImportedItems(
    wanted,
    fallbackStart,
    remaining.map((p) => p.id),
  ).items.map((p): Item => ({ ...p, dayOfMonth: 1 }));
  return { items: [...remaining, ...built], built, kept };
}
