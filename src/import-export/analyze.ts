import { median, type Day, type Item, type Month } from '../engine';
import { parseAmount } from './amounts';
import type { ColumnMapping } from './columns';
import { parseMonth } from './months';
import type { Table } from './table';

export type AnomalyKind =
  'invalid-amount' | 'missing-label' | 'duplicate' | 'high-value' | 'total-mismatch';

export interface Anomaly {
  kind: AnomalyKind;
  /** 1-based row number in the file (including the header row). */
  row?: number;
  label?: string;
  month?: Month;
  /** Kind-specific numbers: declared and computed totals, or the duplicate amounts. */
  declared?: number;
  computed?: number;
  sameAmount?: boolean;
}

export interface ProposedItem {
  label: string;
  /** Amount of the most recent month (minor units). */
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
  /** An item above this multiple of the median amount is flagged (annual amount in a monthly item?). */
  highValueRatio?: number;
}

const TOTAL_LABEL = /^(total|totaux|somme|sum)\b/i;
const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Reads the rows through the column mapping and reports items and anomalies. Pure: no I/O. */
export function analyzeTable(
  rows: Table,
  mapping: ColumnMapping,
  opts: AnalyzeOptions,
): ImportReport {
  const exponent = opts.exponent ?? 2;
  const ratio = opts.highValueRatio ?? 10;
  const anomalies: Anomaly[] = [];
  const entries: { row: number; label: string; key: string; amount: number; month?: Month }[] = [];
  const totals: { row: number; amount: number; month?: Month }[] = [];
  let skipped = 0;

  rows.forEach((r, i) => {
    if (i === 0 && opts.hasHeader) return;
    const row = i + 1;
    const rawLabel = r[mapping.label];
    const label = rawLabel === null || rawLabel === undefined ? '' : String(rawLabel).trim();
    const amount = parseAmount(r[mapping.amount] as string | number | undefined, exponent);
    const month = mapping.month === undefined ? undefined : parseMonth(r[mapping.month]);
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

  // Duplicates: same label in the same month (or twice with no month information).
  const seen = new Map<string, (typeof entries)[number]>();
  const kept: typeof entries = [];
  for (const e of entries) {
    const k = `${e.key}|${e.month ?? ''}`;
    const first = seen.get(k);
    if (first) {
      anomalies.push({
        kind: 'duplicate',
        row: e.row,
        label: e.label,
        month: e.month,
        sameAmount: first.amount === e.amount,
      });
      continue;
    }
    seen.set(k, e);
    kept.push(e);
  }

  // Group by label.
  const groups = new Map<string, { label: string; entries: typeof entries }>();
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

  // High values against the median of all items (needs a few items to mean anything).
  if (items.length >= 4) {
    const med = median(items.map((p) => Math.abs(p.amount)));
    for (const p of items)
      if (med > 0 && Math.abs(p.amount) > ratio * med)
        anomalies.push({ kind: 'high-value', label: p.label, declared: p.amount, computed: med });
  }

  // Totals: compare each declared total with the sum of the rows of the same month (or of the whole file).
  for (const t of totals) {
    const computed = kept
      .filter((e) => t.month === undefined || e.month === t.month)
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

/** Turns proposed items into monthly recurring items. No day is invented: `needsDay` lists what is missing. */
export function buildImportedItems(proposed: ProposedItem[], fallbackStart: Day): ImportedItems {
  const items = proposed.map((p, i): Item => {
    const start = p.firstMonth ? `${p.firstMonth}-01` : fallbackStart;
    return {
      id: `imported-${i + 1}`,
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
