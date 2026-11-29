import {
  Money,
  addDays,
  addMonths,
  clampedDay,
  curve,
  dailyRate,
  diffDays,
  endOfMonth,
  lowPoint,
  monthOf,
  riskyMonths,
  type BudgetData,
  type Currency,
  type Day,
  type Month,
} from '../../../engine';
import { checkBudget, type Check } from '../../../engine/checks';
import { entryToMinorUnits } from '../../amount-entry';
import {
  buildBudget,
  fixedPerMonth,
  incomePerMonth,
  nextAnnualDate,
  STEP_ORDER,
  usableEarlier,
  type AnnualEntry,
  type EntryPeriodicity,
  type OnboardingState,
  type ShareEntry,
  type StepId,
} from './onboarding-state';

/** View-model logic of the onboarding screens: pure functions over the state, calling the engine. */

/** What the entry sheet (income, fixed charge, envelope) returns. */
export interface EntryValue {
  label: string;
  amount: number;
  day: number;
  periodicity: EntryPeriodicity;
  /** Month (1 to 12) of the next due date; only set when the periodicity is not monthly. */
  month?: number;
  type: 'base' | 'bonus';
}

/** Typed text of an amount, from minor units: "800", "800,5" is written "800,50". */
export function unitsToText(units: number | null, exponent: number): string {
  if (units === null) return '';
  const abs = String(Math.abs(units)).padStart(exponent + 1, '0');
  const whole = exponent ? abs.slice(0, -exponent) : abs;
  const fraction = exponent ? abs.slice(-exponent) : '';
  const sign = units < 0 ? '-' : '';
  return /^0*$/.test(fraction) ? `${sign}${whole}` : `${sign}${whole},${fraction}`;
}

/** The same text with the thousands grouped by a plain space ("1 200"), as the mockups show a saved amount. */
export function unitsToGroupedText(units: number | null, exponent: number): string {
  const text = unitsToText(units, exponent);
  const [whole = '', fraction] = text.split(',');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return fraction === undefined ? grouped : `${grouped},${fraction}`;
}

/** Minor units of a typed amount, or undefined while the text is not an amount. */
export function textToUnits(text: string, exponent: number): number | undefined {
  return entryToMinorUnits(text.trim().replace(/\s/g, ''), exponent);
}

/** "€", "$"... for a currency, in a locale. */
export function currencySymbol(currency: Currency, locale: string): string {
  const part = new Intl.NumberFormat(locale, { style: 'currency', currency: currency.code })
    .formatToParts(0)
    .find((p) => p.type === 'currency');
  return part?.value ?? currency.code;
}

/** Long month name ("décembre") without the year. */
export function monthName(month: Month, locale: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const text = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, 15, 12)),
  );
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The budget month that contains today, for a month starting on `startDay`; it is named after the month it ends in. */
export interface PeriodExample {
  from: Day;
  to: Day;
  /** The month the period ends in (its name). */
  month: Month;
  /** Share of the period already elapsed today, 0 to 1. */
  elapsed: number;
}

export function periodExample(startDay: number, today: Day): PeriodExample {
  const thisMonth = monthOf(today);
  const startThis = clampedDay(thisMonth, startDay);
  const from =
    startDay <= 1 || today >= startThis
      ? startThis
      : clampedDay(addMonths(thisMonth, -1), startDay);
  const to =
    startDay <= 1
      ? endOfMonth(monthOf(from))
      : addDays(clampedDay(addMonths(monthOf(from), 1), startDay), -1);
  const length = diffDays(from, to) + 1;
  return {
    from,
    to,
    month: monthOf(to),
    elapsed: Math.min(1, Math.max(0, (diffDays(from, today) + 1) / length)),
  };
}

/** The day of the month that today's period would start on for each choice. */
export function startDayFor(mode: 'first' | 'salary', salaryDay: number | undefined): number {
  return mode === 'salary' && salaryDay !== undefined ? salaryDay : 1;
}

// ---------------------------------------------------------------------------------------------------------------
// End dates (step 8)

/** Month (1 to 12) and year of an end date. */
export function endParts(end: Day | undefined): { month: number; year: number } | undefined {
  return end ? { month: Number(end.slice(5, 7)), year: Number(end.slice(0, 4)) } : undefined;
}

/**
 * The end date (last day of a month) after the user picks a month and/or a year. A part that is not picked comes
 * from the current end, or from today (this year, or next year when that month has passed); the result is never
 * before the current month.
 */
export function pickEnd(
  current: Day | undefined,
  pick: { month?: number; year?: number },
  today: Day,
): Day {
  const now = endParts(today)!;
  const cur = endParts(current);
  const month = pick.month ?? cur?.month ?? now.month;
  let year = pick.year ?? cur?.year ?? now.year;
  if (pick.year === undefined && cur === undefined && month < now.month) year = now.year + 1;
  if (year === now.year && month < now.month)
    return endOfMonth(`${year}-${String(now.month).padStart(2, '0')}`);
  return endOfMonth(`${year}-${String(month).padStart(2, '0')}`);
}

/** Years offered for an end date: this year and the next 40. */
export function endYears(today: Day): number[] {
  const y = Number(today.slice(0, 4));
  return Array.from({ length: 41 }, (_, i) => y + i);
}

// ---------------------------------------------------------------------------------------------------------------
// Provision priming (step 11)

export type ProvisionEstimate =
  { kind: 'none' } | { kind: 'ready'; perDay: number } | { kind: 'unavailable' };

/**
 * The untracked-spending rate the engine would estimate from the earlier balance: ready (minor units per day, may be
 * zero when the earlier balance implies no untracked spending), unavailable when the answers cannot give an estimate
 * yet (no balance today, earlier balance too recent), none when there is no earlier balance.
 */
export function provisionEstimate(state: OnboardingState, today: Day): ProvisionEstimate {
  if (!state.earlier) return { kind: 'none' };
  if (state.balance === null || !usableEarlier(state, today)) return { kind: 'unavailable' };
  const rate = dailyRate(buildBudget(state, today));
  return rate.active ? { kind: 'ready', perDay: Math.round(rate.rate) } : { kind: 'unavailable' };
}

// ---------------------------------------------------------------------------------------------------------------
// Annual expenses (step 9)

export interface SpreadPreview {
  count: number;
  /** Largest installment. */
  perInstallment: number;
  /** False when the installments are not all equal. */
  even: boolean;
  firstMonth: Month;
  lastMonth: Month;
  total: number;
}

export function spreadPreview(
  entry: Pick<AnnualEntry, 'amount' | 'month' | 'day' | 'spread'>,
  today: Day,
  currency: Currency,
): SpreadPreview | undefined {
  if (
    entry.spread === null ||
    entry.spread < 2 ||
    !Number.isSafeInteger(entry.amount) ||
    entry.amount <= 0
  )
    return undefined;
  const parts = Money.fromMinorUnits(entry.amount, currency)
    .allocate(Array(entry.spread).fill(1))
    .map((p) => p.minorUnits);
  const first = monthOf(nextAnnualDate(today, entry.month, entry.day));
  return {
    count: entry.spread,
    perInstallment: Math.max(...parts),
    even: parts.every((p) => p === parts[0]),
    firstMonth: first,
    lastMonth: addMonths(first, entry.spread - 1),
    total: entry.amount,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Sharing (step 10)

/** The share choices offered for "my part", in basis points of the other person's share. */
export const MY_SHARE_PERCENTS = [10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90];

export const myShareBp = (s: ShareEntry): number => 10000 - s.otherRateBp;

/** What the user pays of each shared item per month (only their own part). */
export function myParts(state: OnboardingState): { id: string; label: string; amount: number }[] {
  const out: { id: string; label: string; amount: number }[] = [];
  for (const share of state.sharing.shares) {
    const item =
      state.charges.find((c) => c.id === share.itemId) ??
      state.variables.find((c) => c.id === share.itemId) ??
      state.annuals.find((c) => c.id === share.itemId);
    if (!item) continue;
    const mine = Money.fromMinorUnits(item.amount).allocate([
      myShareBp(share),
      share.otherRateBp,
    ])[0]!.minorUnits;
    out.push({ id: item.id, label: item.label, amount: mine });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Review (step 13)

export interface ReviewSummary {
  data: BudgetData;
  balance: number;
  incomePerMonth: number;
  fixedPerMonth: number;
  /** Untracked spending per day when the engine can estimate it. */
  untrackedPerDay?: number;
  checks: Check[];
  /** Number of months below the safety threshold in the next 12, and the lowest point. */
  risky: { count: number; low: { date: Day; balance: number } };
}

export function reviewSummary(
  state: OnboardingState,
  today: Day,
  existing?: BudgetData,
): ReviewSummary {
  const data = buildBudget(state, today, existing);
  const rate = dailyRate(data);
  const points = curve(data, 12);
  const low = points.length ? lowPoint(points) : { date: today, balance: state.balance ?? 0 };
  return {
    data,
    balance: state.balance ?? 0,
    incomePerMonth: incomePerMonth(state),
    fixedPerMonth: fixedPerMonth(state),
    ...(rate.active ? { untrackedPerDay: Math.round(rate.rate) } : {}),
    checks: checkBudget(data),
    risky: {
      count: riskyMonths(points, data.budget.minBalance).length,
      low,
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Resume (screen "Vous aviez commencé")

/** Steps shown as "already done" chips on the resume screen: the data steps before the resumed one, last three. */
const CHIP_STEPS: StepId[] = [
  'balance',
  'income',
  'month-start',
  'fixed-charges',
  'variable',
  'loans',
  'annual',
  'sharing',
  'provision',
  'reminder',
];

export function doneSteps(step: StepId): StepId[] {
  const i = CHIP_STEPS.indexOf(step);
  const before =
    i < 0 ? CHIP_STEPS.filter((s) => stepIndex(s) < stepIndex(step)) : CHIP_STEPS.slice(0, i);
  return before.slice(-3);
}
const stepIndex = (s: StepId) => STEP_ORDER.indexOf(s);

/** Day of the month of a "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM" stamp, split into a day and a time. */
export function splitStamp(stamp: string): { day: Day; hour: string; minute: string } | undefined {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(stamp);
  return m ? { day: m[1]!, hour: String(Number(m[2])), minute: m[3]! } : undefined;
}
