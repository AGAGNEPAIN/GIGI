import { dayOfMonthOf, monthOf, type Day, type Month } from '../engine';

const parts = (day: Day) => day.split('-').map(Number) as [number, number, number];

/** Dates are formatted at noon UTC so no time zone can move them to another day. */
const atNoonUtc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 12));

/** "15 nov." ("1er déc." in French for the first of the month). */
export function formatDay(day: Day, locale = 'fr-FR'): string {
  const [y, m, d] = parts(day);
  const month = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(
    atNoonUtc(y, m, d),
  );
  const label = locale.startsWith('fr') && d === 1 ? '1er' : String(d);
  return `${label} ${month}`;
}

/** "15 nov. 2026". */
export function formatDayWithYear(day: Day, locale = 'fr-FR'): string {
  return `${formatDay(day, locale)} ${parts(day)[0]}`;
}

/** "Novembre 2026" (capitalised). */
export function formatMonthYear(month: Month, locale = 'fr-FR'): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const text = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(atNoonUtc(y, m, 1));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "novembre": the month alone, for a text where the year is obvious. */
export function formatMonthName(month: Month, locale = 'fr-FR'): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
    atNoonUtc(y, m, 1),
  );
}

/** "nov." / "Nov." month abbreviation for table headers and axes. */
export function formatMonthShort(month: Month, locale = 'fr-FR'): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(
    atNoonUtc(y, m, 1),
  );
}

/** "Sam. 28 nov." */
export function formatWeekdayDay(day: Day, locale = 'fr-FR'): string {
  const [y, m, d] = parts(day);
  const wd = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(
    atNoonUtc(y, m, d),
  );
  return `${wd.charAt(0).toUpperCase()}${wd.slice(1)} ${formatDay(day, locale)}`;
}

export { dayOfMonthOf, monthOf };
