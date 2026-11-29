import { fromDayNumber, monthOf, type Month } from '../engine';

/**
 * Month names recognised in spreadsheets, by their first 3 letters (French and English).
 * This is parsing data for user files, not UI text.
 */
const MONTH_PREFIXES: Record<string, number> = {
  jan: 1,
  janv: 1,
  feb: 2,
  fev: 2,
  fév: 2,
  mar: 3,
  apr: 4,
  avr: 4,
  may: 5,
  mai: 5,
  jun: 6,
  juin: 6,
  jul: 7,
  juil: 7,
  aug: 8,
  aou: 8,
  aoû: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
  déc: 12,
};

const pad = (n: number) => String(n).padStart(2, '0');
const valid = (y: number, m: number): Month | undefined =>
  y >= 1900 && y <= 2200 && m >= 1 && m <= 12 ? `${y}-${pad(m)}` : undefined;

/**
 * Month of a spreadsheet cell: ISO date or month, MM/YYYY, DD/MM/YYYY (day first), "nov. 2026", "November 2026",
 * a Date (read as UTC) or an Excel serial number.
 */
export function parseMonth(value: unknown): Month | undefined {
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
  let m = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?(?:[t ].*)?$/.exec(s);
  if (m) return valid(Number(m[1]), Number(m[2]));
  m = /^(?:\d{1,2}[/.-])?(\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return valid(Number(m[2]), Number(m[1]));
  m = /^([a-zéûà]+)\.?\s*[-/]?\s*'?(\d{2}|\d{4})$/.exec(s);
  if (m) {
    const name = m[1]!;
    const month =
      MONTH_PREFIXES[name] ?? MONTH_PREFIXES[name.slice(0, 3)] ?? MONTH_PREFIXES[name.slice(0, 4)];
    const year = m[2]!.length === 2 ? 2000 + Number(m[2]) : Number(m[2]);
    return month ? valid(year, month) : undefined;
  }
  return undefined;
}
