import { parseAmount } from './amounts';
import { parseMonth } from './months';
import type { Cell, Table } from './table';

export interface ColumnMapping {
  /** Column indexes (0-based). `month` is optional: without it each row is a single monthly amount. */
  label: number;
  amount: number;
  month?: number;
}

/** Header keywords (French and English), by priority: earlier keywords win over later ones. */
const KEYWORDS = {
  label: [
    'libelle',
    'libellé',
    'label',
    'poste',
    'name',
    'nom',
    'description',
    'item',
    'categorie',
    'catégorie',
    'category',
  ],
  amount: [
    'montant',
    'amount',
    'valeur',
    'value',
    'somme',
    'prix',
    'price',
    'cout',
    'coût',
    'cost',
    'total',
  ],
  month: ['mois', 'month', 'periode', 'période', 'period', 'date'],
};

const norm = (c: Cell): string =>
  String(c ?? '')
    .trim()
    .toLowerCase();

/** A header matches a keyword when it is that word, or starts with it as a whole word ("Montant (EUR)"). */
const matches = (header: Cell, keyword: string): boolean => {
  const h = norm(header);
  return h === keyword || (h.startsWith(keyword) && !/[a-zà-ÿ]/.test(h[keyword.length] ?? ''));
};

/** Guesses which column is the label, the amount and the month from the header row. */
export function detectColumns(headers: Cell[]): Partial<ColumnMapping> {
  const found: Partial<ColumnMapping> = {};
  const used = new Set<number>();
  for (const field of ['label', 'amount', 'month'] as const) {
    for (const keyword of KEYWORDS[field]) {
      const i = headers.findIndex((h, idx) => !used.has(idx) && matches(h, keyword));
      if (i >= 0) {
        found[field] = i;
        used.add(i);
        break;
      }
    }
  }
  return found;
}

/** Fallback without a header row: classify columns by what their cells parse as (amount, month, or text). */
export function guessColumnsFromData(rows: Table): Partial<ColumnMapping> {
  const sample = rows.slice(0, 20);
  const cols = Math.max(0, ...sample.map((r) => r.length));
  const share = (i: number, test: (c: Cell) => boolean) => {
    const cells = sample.map((r) => r[i]).filter((c) => c !== null && c !== undefined);
    return cells.length === 0 ? 0 : cells.filter(test).length / cells.length;
  };
  const isMonth = (c: Cell) => parseMonth(c) !== undefined;
  const isAmount = (c: Cell) => !isMonth(c) && parseAmount(c) !== undefined;
  const isText = (c: Cell) =>
    typeof c === 'string' && parseAmount(c) === undefined && parseMonth(c) === undefined;
  const indexes = [...Array(cols).keys()];
  const best = (score: (i: number) => number, exclude: number[]) =>
    indexes.filter((i) => !exclude.includes(i)).sort((a, b) => score(b) - score(a))[0];
  const label = best((i) => share(i, isText), []);
  const amount = best((i) => share(i, isAmount), label === undefined ? [] : [label]);
  const month = best(
    (i) => share(i, isMonth),
    [label, amount].filter((x): x is number => x !== undefined),
  );
  return {
    label,
    amount,
    month: month !== undefined && share(month, isMonth) > 0.5 ? month : undefined,
  };
}
