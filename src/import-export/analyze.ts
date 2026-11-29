import { median, type Day, type Item, type Month } from '../engine';
import { parseAmount } from './amounts';
import type { ColumnMapping } from './columns';
import { parseMonth } from './months';
import type { Table } from './table';

export type AnomalyKind =
  | 'invalid-amount'
  | 'missing-label'
  | 'duplicate'
  | 'high-value'
  | 'total-mismatch'
  | 'negative-amount';

export interface Anomaly {
  kind: AnomalyKind;
  /** 1-based line in the file when the source lines are known (see AnalyzeOptions.sourceLines), else 1-based row of the table. */
  row?: number;
  label?: string;
  month?: Month;
  /** Kind-specific numbers: declared and computed totals, or the amount and the median for a high value. */
  declared?: number;
  computed?: number;
  /** Duplicate rows: whether the repeated row had the same amount (it is then ignored) or a different one (it is added up). */
  sameAmount?: boolean;
}

export interface ProposedItem {
  label: string;
  /** Amount of the most recent month (minor units). Negative rows are kept negative here and flagged. */
  amount: number;
  firstMonth?: Month;
  months: Month[];
}

export interface ImportReport {
  items: ProposedItem[];
  anomalies: Anomaly[];
  /** Rows ignored (empty, invalid) and rows recognised as file totals. */
  skippedRows: number;
  totalRows: number;
}

export interface AnalyzeOptions {
  hasHeader: boolean;
  exponent?: number;
  /** An item above this multiple of the median amount is flagged (annual amount in a monthly item?). Default 10. */
  highValueRatio?: number;
  /** Source line of each table row (from parseCsvDetailed), so anomalies point at real file lines. */
  sourceLines?: number[];
  /** DD/MM/YYYY (default) or MM/DD/YYYY for ambiguous dates. */
  dayFirst?: boolean;
}

/** A file total: the label is exactly "total" (or similar), optionally followed by ":" or "-" and a note. "Total Energies" is an item. */
const TOTAL_LABEL = /^(?:grand\s+)?(?:total|totaux|somme|sum)\s*(?:[:\-–].*)?$/i;
const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

type Entry = { row: number; label: string; key: string; amount: number; month?: Month };

/** Reads the rows through the column mapping and reports items and anomalies. Pure: no I/O. */
export function analyzeTable(
  rows: Table,
  mapping: ColumnMapping,
  opts: AnalyzeOptions,
): ImportReport {
  const exponent = opts.exponent ?? 2;
  const ratio = opts.highValueRatio ?? 10;
  const anomalies: Anomaly[] = [];
  const entries: Entry[] = [];
  const totals: { row: number; amount: number; month?: Month }[] = [];
  let skipped = 0;

  rows.forEach((r, i) => {
    if (i === 0 && opts.hasHeader) return;
    const row = opts.sourceLines?.[i] ?? i + 1;
    const rawLabel = r[mapping.label];
    const label = rawLabel === null || rawLabel === undefined ? '' : String(rawLabel).trim();
    const amount = parseAmount(r[mapping.amount], exponent);
    const month =
      mapping.month === undefined
        ? undefined
        : parseMonth(r[mapping.month], { dayFirst: opts.dayFirst });
    if (label === '' && (r[mapping.amount] === null || r[mapping.amount] === undefined))
      return void skipped++;
    if (label === '') {
      anomalies.push({ kind: 'missing-label', row });
      return void skipped++;
    }
    if (amount === undefined) {
      anomalies.push({ kind: 'invalid-amount', row, label });
      return void skipped++;
    }
    if (TOTAL_LABEL.test(label)) {
      totals.push({ row, amount, month });
      return void skipped++;
    }
    entries.push({ row, label, key: norm(label), amount, month });
  });

  // Duplicates (same label, same month): an identical repeat is ignored; a different amount is added up, so no money is lost.
  const first = new Map<string, Entry>();
  const kept: Entry[] = [];
  for (const e of entries) {
    const k = `${e.key}|${e.month ?? ''}`;
    const prev = first.get(k);
    if (prev) {
      anomalies.push({
        kind: 'duplicate',
        row: e.row,
        label: e.label,
        month: e.month,
        sameAmount: prev.amount === e.amount,
      });
      if (prev.amount !== e.amount) prev.amount += e.amount;
      continue;
    }
    const copy = { ...e };
    first.set(k, copy);
    kept.push(copy);
  }

  const groups = new Map<string, { label: string; entries: Entry[] }>();
  for (const e of kept) {
    const g = groups.get(e.key) ?? { label: e.label, entries: [] };
    g.entries.push(e);
    groups.set(e.key, g);
  }
  const items: ProposedItem[] = [...groups.values()].map((g) => {
    const dated = g.entries
      .filter((e) => e.month !== undefined)
      .sort((a, b) => (a.month! < b.month! ? -1 : 1));
    const latest = dated.at(-1) ?? g.entries.at(-1)!;
    return {
      label: g.label,
      amount: latest.amount,
      firstMonth: dated[0]?.month,
      months: dated.map((e) => e.month!),
    };
  });

  for (const p of items)
    if (p.amount < 0)
      anomalies.push({ kind: 'negative-amount', label: p.label, declared: p.amount });

  // High values against the median of all items (needs a few items to mean anything).
  if (items.length >= 4) {
    const med = median(items.map((p) => Math.abs(p.amount)));
    for (const p of items)
      if (med > 0 && Math.abs(p.amount) > ratio * med)
        anomalies.push({ kind: 'high-value', label: p.label, declared: p.amount, computed: med });
  }

  // Totals: compare each declared total with the rows of its month; a total without a month is compared with the latest month of the file.
  const months = kept.map((e) => e.month).filter((m): m is Month => m !== undefined);
  const latestMonth = months.length > 0 ? months.reduce((a, b) => (a > b ? a : b)) : undefined;
  for (const t of totals) {
    const month = t.month ?? latestMonth;
    const computed = kept
      .filter((e) => month === undefined || e.month === month)
      .reduce((s, e) => s + e.amount, 0);
    if (computed !== t.amount)
      anomalies.push({
        kind: 'total-mismatch',
        row: t.row,
        month: t.month,
        declared: t.amount,
        computed,
      });
  }
  return { items, anomalies, skippedRows: skipped, totalRows: totals.length };
}

export interface ImportedItems {
  items: Item[];
  /** Ids of items whose day of the month is unknown (the file has no day): the user must set it. */
  needsDay: string[];
}

/**
 * Turns proposed items into monthly recurring items. No day is invented: `needsDay` lists what is missing.
 * Amounts become positive (negative rows are flagged by the analysis). Ids never collide with `existingIds`.
 */
export function buildImportedItems(
  proposed: ProposedItem[],
  fallbackStart: Day,
  existingIds: string[] = [],
): ImportedItems {
  const taken = new Set(existingIds);
  let n = 0;
  const nextId = () => {
    do n++;
    while (taken.has(`imported-${n}`));
    taken.add(`imported-${n}`);
    return `imported-${n}`;
  };
  const items = proposed.map((p): Item => {
    const start = p.firstMonth ? `${p.firstMonth}-01` : fallbackStart;
    return {
      id: nextId(),
      label: p.label,
      category: 'imported',
      type: 'recurring',
      periodicity: 'monthly',
      start,
      versions: [{ effectiveFrom: start, amount: Math.abs(p.amount) }],
    };
  });
  return { items, needsDay: items.map((p) => p.id) };
}
