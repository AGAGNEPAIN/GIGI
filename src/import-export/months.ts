import { daysInMonth, fromDayNumber, monthOf, type Month } from '../engine';

/**
 * Month names recognised in spreadsheets, whole words only (French and English, with and without accents).
 * This is parsing data for user files, not UI text.
 */
const MONTH_WORDS: [number, string[]][] = [
  [1, ['jan', 'january', 'janv', 'janvier']],
  [2, ['feb', 'february', 'fev', 'fevr', 'fevrier', 'fév', 'févr', 'février']],
  [3, ['mar', 'march', 'mars']],
  [4, ['apr', 'april', 'avr', 'avril']],
  [5, ['may', 'mai']],
  [6, ['jun', 'june', 'juin']],
  [7, ['jul', 'july', 'juil', 'juillet']],
  [8, ['aug', 'august', 'aou', 'aout', 'aoû', 'août']],
  [9, ['sep', 'sept', 'september', 'septembre']],
  [10, ['oct', 'october', 'octobre']],
  [11, ['nov', 'november', 'novembre']],
  [12, ['dec', 'december', 'decembre', 'déc', 'décembre']],
];
const MONTH_BY_WORD = new Map(
  MONTH_WORDS.flatMap(([n, words]) => words.map((w) => [w, n] as const)),
);

const pad = (n: number) => String(n).padStart(2, '0');
const valid = (y: number, m: number, d?: number): Month | undefined =>
  y >= 1900 &&
  y <= 2200 &&
  m >= 1 &&
  m <= 12 &&
  (d === undefined || (d >= 1 && d <= daysInMonth(y, m)))
    ? `${y}-${pad(m)}`
    : undefined;

export interface MonthOptions {
  /** DD/MM/YYYY (default) or MM/DD/YYYY. An unambiguous date (a part above 12) is read correctly either way. */
  dayFirst?: boolean;
}

/**
 * Month of a spreadsheet cell: ISO date or month (also with / or .), MM/YYYY, DD/MM/YYYY, "nov. 2026",
 * "November 2026", "nov-26", a Date (read as UTC) or an Excel serial number.
 */
export function parseMonth(value: unknown, opts: MonthOptions = {}): Month | undefined {
  if (value instanceof Date)
    return Number.isNaN(value.getTime())
      ? undefined
      : valid(value.getUTCFullYear(), value.getUTCMonth() + 1);
  if (typeof value === 'number')
    return value > 20000 && value < 90000
      ? monthOf(fromDayNumber(Math.floor(value) - 25569))
      : undefined;
  if (typeof value !== 'string') return undefined;
  const s = value
    .trim()
    .toLowerCase()
    .replace(/\u00a0/g, ' ');
  let m = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?(?:[t ].*)?$/.exec(s);
  if (m) return valid(Number(m[1]), Number(m[2]), m[3] === undefined ? undefined : Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return valid(Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) {
    const first = Number(m[1]);
    const second = Number(m[2]);
    let month: number;
    let day: number;
    if (first > 12)
      [day, month] = [first, second]; // clearly day-first
    else if (second > 12)
      [month, day] = [first, second]; // clearly month-first
    else if (opts.dayFirst ?? true) [day, month] = [first, second];
    else [month, day] = [first, second];
    return valid(Number(m[3]), month, day);
  }
  m = /^([a-zéûèà]+)\.?(?:\s*([-/])\s*|\s*(')|\s+)(\d{4}|\d{2})$/.exec(s);
  if (m) {
    const month = MONTH_BY_WORD.get(m[1]!);
    const year = m[4]!;
    if (!month) return undefined;
    // A bare two-digit number after a month name is a day, not a year: "nov 12". Only "nov-26" or "nov'26" are years.
    if (year.length === 2) return m[2] || m[3] ? valid(2000 + Number(year), month) : undefined;
    return valid(Number(year), month);
  }
  return undefined;
}
