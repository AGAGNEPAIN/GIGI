import type { Cell, Table } from './table';

export interface ColumnMapping {
  /** Column indexes (0-based). `month` is optional: without it each row is a single monthly amount. */
  label: number;
  amount: number;
  month?: number;
}

/** Header keywords (French and English) used to guess the columns of a user file. */
const KEYWORDS = {
  label: [
    'libelle',
    'libellé',
    'label',
    'name',
    'nom',
    'poste',
    'description',
    'item',
    'category',
    'categorie',
    'catégorie',
  ],
  amount: [
    'montant',
    'amount',
    'value',
    'valeur',
    'somme',
    'total',
    'prix',
    'price',
    'cost',
    'cout',
    'coût',
  ],
  month: ['mois', 'month', 'date', 'periode', 'période', 'period'],
};

const norm = (c: Cell): string =>
  String(c ?? '')
    .trim()
    .toLowerCase();

/** Guesses which column is the label, the amount and the month from the header row. */
export function detectColumns(headers: Cell[]): Partial<ColumnMapping> {
  const found: Partial<ColumnMapping> = {};
  const used = new Set<number>();
  for (const field of ['label', 'amount', 'month'] as const) {
    const i = headers.findIndex(
      (h, idx) =>
        !used.has(idx) && KEYWORDS[field].some((k) => norm(h) === k || norm(h).startsWith(k)),
    );
    if (i >= 0) {
      found[field] = i;
      used.add(i);
    }
  }
  return found;
}

/** Fallback when there is no header row: first text column = label, then amount, then month. */
export function guessColumnsFromData(rows: Table): Partial<ColumnMapping> {
  const sample = rows.slice(0, 10);
  const cols = Math.max(0, ...sample.map((r) => r.length));
  const textual = (i: number) =>
    sample.filter(
      (r) => typeof r[i] === 'string' && Number.isNaN(Number(String(r[i]).replace(',', '.'))),
    ).length;
  const label = [...Array(cols).keys()].sort((a, b) => textual(b) - textual(a))[0];
  const rest = [...Array(cols).keys()].filter((i) => i !== label);
  return { label, amount: rest[0], month: rest[1] };
}
