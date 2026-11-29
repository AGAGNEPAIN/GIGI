/** Civil dates without the Date object (pure, deterministic engine). Day = 'YYYY-MM-DD', Month = 'YYYY-MM'. */
export type Day = string;
export type Month = string;

const pad = (n: number, l = 2) => String(n).padStart(l, '0');

function parse(d: Day): [number, number, number] {
  const [y, m, dd] = d.split('-').map(Number);
  return [y!, m!, dd!];
}

function daysSinceEpoch(y: number, m: number, d: number): number {
  const a = m <= 2 ? y - 1 : y;
  const era = Math.floor(a / 400);
  const yoe = a - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(z0: number): [number, number, number] {
  const z = z0 + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return [yoe + era * 400 + (m <= 2 ? 1 : 0), m, d];
}

export const toDayNumber = (d: Day): number => daysSinceEpoch(...parse(d));
export const fromDayNumber = (n: number): Day => {
  const [y, m, d] = civilFromDays(n);
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
};
export const addDays = (d: Day, n: number): Day => fromDayNumber(toDayNumber(d) + n);
/** Number of days from `a` to `b` (positive when b is after a). */
export const diffDays = (a: Day, b: Day): number => toDayNumber(b) - toDayNumber(a);

export const daysInMonth = (year: number, month: number): number => {
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]!;
};

export const monthOf = (d: Day): Month => d.slice(0, 7);
const parseMonth = (m: Month): [number, number] => {
  const [y, mm] = m.split('-').map(Number);
  return [y!, mm!];
};
export const monthIndex = (m: Month): number => {
  const [y, mm] = parseMonth(m);
  return y * 12 + mm - 1;
};
export const monthFromIndex = (i: number): Month =>
  `${pad(Math.floor(i / 12), 4)}-${pad((i % 12) + 1)}`;
export const addMonths = (m: Month, n: number): Month => monthFromIndex(monthIndex(m) + n);
export const startOfMonth = (m: Month): Day => `${m}-01`;
export const endOfMonth = (m: Month): Day => {
  const [y, mm] = parseMonth(m);
  return `${m}-${pad(daysInMonth(y, mm))}`;
};
/** Day `d` of the month, clamped to the last day (31 becomes 28 in February). */
export const clampedDay = (m: Month, d: number): Day => {
  const [y, mm] = parseMonth(m);
  return `${m}-${pad(Math.max(1, Math.min(Math.trunc(d), daysInMonth(y, mm))))}`;
};
export const dayOfMonthOf = (d: Day): number => parse(d)[2];
/** The same day `n` months earlier or later, clamped. */
export const shiftMonths = (d: Day, n: number): Day =>
  clampedDay(addMonths(monthOf(d), n), dayOfMonthOf(d));
