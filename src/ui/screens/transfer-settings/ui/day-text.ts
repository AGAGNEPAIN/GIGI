import type { Day } from '../../../../engine';

/** A day as the form fields of the mockups show it: "1 janv. 2024", "1 mars 2027" (a plain "1", never "1er"). */
export function dayText(day: Day, locale: string): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, date, 12)));
}
