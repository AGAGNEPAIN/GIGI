import { monthOf, type Day, type Month } from '../../../engine';
import { formatMonthShort } from '../../format-date';

const noonUtc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 12));
const ymd = (day: Day) => day.split('-').map(Number) as [number, number, number];

/** "octobre" (lower case, for sentences such as "Clôturer octobre"). */
export function monthName(month: Month, locale = 'fr-FR'): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
    noonUtc(y, m, 1),
  );
}

/** "Octobre" (first letter capitalised, for a title). */
export function monthNameCapitalised(month: Month, locale = 'fr-FR'): string {
  const name = monthName(month, locale);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** "12 décembre"; `firstOfMonth` (the ordinal word of the language, from the messages) replaces "1" for the first. */
export function dayAndMonthLong(day: Day, locale = 'fr-FR', firstOfMonth?: string): string {
  const [y, m, d] = ymd(day);
  const month = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
    noonUtc(y, m, d),
  );
  return `${d === 1 && firstOfMonth !== undefined ? firstOfMonth : d} ${month}`;
}

/** "janv. 2026" (the history of amounts). */
export function monthYearShort(day: Day, locale = 'fr-FR'): string {
  return `${formatMonthShort(monthOf(day), locale)} ${day.slice(0, 4)}`;
}

/** "€" for "EUR" (the symbol shown next to an amount field). */
export function currencySymbol(code: string, locale = 'fr-FR'): string {
  const part = new Intl.NumberFormat(locale, { style: 'currency', currency: code })
    .formatToParts(0)
    .find((p) => p.type === 'currency');
  return part?.value ?? code;
}

/** "nov." capitalised for a column header: "Nov.". */
export function columnLabel(month: Month, locale = 'fr-FR'): string {
  const s = formatMonthShort(month, locale);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "1 déc. 2026": a day with its year, the first of the month as a plain number (the form's date boxes). */
export function dayWithYearPlain(day: Day, locale = 'fr-FR'): string {
  const [y, m, d] = ymd(day);
  const month = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(
    noonUtc(y, m, d),
  );
  return `${d} ${month} ${y}`;
}
