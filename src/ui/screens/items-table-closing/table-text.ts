import type { Currency, Month } from '../../../engine';
import { amountForScreenReader, formatAmount } from '../../format';
import { formatDay, formatMonthYear } from '../../format-date';
import { t } from '../../i18n/index.svelte';
import { mt } from './t';
import type {
  CellStatus,
  OpeningCell,
  RowSub,
  TableColumn,
  TableRow,
  TableView,
} from './table-model';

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
    case 'arrived':
      return mt('table.arrived', { date: formatDay(sub.date, locale) });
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

export interface AdjustmentLine {
  key: 'spent' | 'extra' | 'kept';
  sub: string;
  /** A tap on it says what it is. */
  explained: boolean;
  /** One amount per column. */
  values: number[];
}

/** The lines that bring the calculation to the figure of the home screen; none when it is already there. */
export function adjustmentLines(view: TableView): AdjustmentLine[] {
  // The name gives the sign ("− Dépenses du quotidien"), like the other lines of the calculation.
  const spent = (view.gaps.find((x) => x !== 0) ?? 0) < 0;
  const lines: AdjustmentLine[] = [
    {
      key: spent ? 'spent' : 'extra',
      sub: mt(spent ? 'table.spent.sub' : 'table.extra.sub'),
      explained: true,
      values: spent ? view.gaps.map((x) => 0 - x) : view.gaps,
    },
    { key: 'kept', sub: mt('table.kept.sub'), explained: false, values: view.kept },
  ];
  return lines.filter((l) => l.values.some((x) => x !== 0));
}

/** Whether the first days are worth showing: calendar months all start on the 1st. */
export const showsStarts = (view: TableView): boolean =>
  view.startsWithPay || view.columns.some((c) => !c.start.date.endsWith('-01'));

/** "A commencé le 30 déc. avec votre salaire · jusque vers le 30 janv.", under the name of a month. */
export function spanText(column: TableColumn, startsWithPay: boolean): string {
  const { start, end } = column;
  const key = column.begun
    ? startsWithPay
      ? 'sincePay'
      : 'since'
    : start.estimated
      ? 'fromAbout'
      : 'from';
  return [
    mt(`table.start.${key}`, { date: formatDay(start.date, locale) }),
    mt(end.estimated ? 'table.start.untilAbout' : 'table.start.until', {
      date: formatDay(end.date, locale),
    }),
  ].join(' · ');
}
