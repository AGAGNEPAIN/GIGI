import type { Currency, Month } from '../../../engine';
import { amountForScreenReader, formatAmount } from '../../format';
import { formatDay, formatMonthYear } from '../../format-date';
import { t } from '../../i18n/index.svelte';
import { mt } from './t';
import type { CellStatus, OpeningCell, RowSub, TableRow } from './table-model';

/** The words of the monthly table, the same in the grid (wide screens) and in the list of one month (phones). */
const locale = 'fr-FR';

/** "le 5", "12 déc.", "remboursement". */
export function subText(sub: RowSub): string | undefined {
  switch (sub.kind) {
    case 'day':
      return mt('table.day', { day: sub.day });
    case 'date':
      return formatDay(sub.date, locale);
    case 'range':
      return mt('table.dayRange', { from: sub.from, to: sub.day });
    case 'pay':
      return mt('table.withPay', {
        income: mt(sub.salary ? 'pay.salary' : 'pay.income'),
      });
    case 'reimbursement':
      return mt('table.shared');
    default:
      return undefined;
  }
}

/** The name of a category; the ones of an import have no name of their own. */
export const categoryName = (category: string): string =>
  category === 'imported' ? mt('category.imported') : category;

/** "le 5", or "Logement · le 5" for a row that is alone in its category. */
export const subLine = (row: TableRow, category?: string): string =>
  [category === undefined ? undefined : categoryName(category), subText(row.sub)]
    .filter((part) => part !== undefined)
    .join(' · ');

export const rowLabel = (r: TableRow): string =>
  r.special === 'reimbursement'
    ? mt('table.reimbursement', { label: r.of ?? '' })
    : (r.label ?? '');

/** Full spoken name of an amount: "Loyer, Novembre 2026 : 800 €, Prévu". */
export const cellLabel = (
  r: TableRow,
  month: Month,
  value: number,
  status: CellStatus,
  currency: Currency,
): string =>
  mt('table.cell', {
    item: rowLabel(r),
    month: formatMonthYear(month, locale),
    amount: value === 0 ? mt('table.noAmount') : formatAmount(value, currency, locale),
    status: mt(`table.status.${status}`),
  });

export const openingLabel = (cell: OpeningCell, month: Month, currency: Currency): string =>
  mt('table.openingCell', {
    month: formatMonthYear(month, locale),
    amount: amountForScreenReader(cell.value ?? 0, currency, t('common.negativeWord'), locale),
    state: mt(`table.opening.${cell.state}`),
  });
