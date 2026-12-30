import {
  addMonths,
  amountAt,
  dayOfMonthOf,
  median,
  monthOf,
  occurrencesOf,
  currentMonth,
  periodEnd,
  periodOf,
  periodStart,
  type AmountVersion,
  type BudgetData,
  type Day,
  type Income,
  type Month,
  type Periodicity,
} from '../../../../engine';
import { uniqueId } from '../ids';

// ---------------------------------------------------------------------------------------------------------------
// Abnormal amount alert (F3: "alerte de saisie aberrante par rapport à la médiane des mois précédents")
// ---------------------------------------------------------------------------------------------------------------

/** An amount more than this many times above the median, or below its inverse, is flagged. */
export const ALERT_RATIO = 2;
/** The previous months looked at. */
export const HISTORY_MONTHS = 6;
/** Fewer previous amounts than this and no alert is given (not enough to call anything abnormal). */
export const MIN_HISTORY = 2;

/**
 * The amounts an income had in the months before the month of `today` (at most `months`, none before it
 * started). A monthly income gives one amount per month. For other periodicities (a yearly bonus, a one-off) the
 * months say nothing, so the amounts of its versions are used instead.
 */
export function incomeHistory(
  income: Income,
  today: Day,
  months = HISTORY_MONTHS,
  periodStartDay = 1,
): number[] {
  if (income.periodicity !== 'monthly')
    return [...income.versions]
      .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1))
      .map((v) => v.amount);
  const thisMonth = periodOf(today, periodStartDay);
  const first = periodOf(income.start, periodStartDay);
  const out: number[] = [];
  for (let i = months; i >= 1; i--) {
    const month = addMonths(thisMonth, -i);
    if (month < first) continue;
    out.push(amountAt(income.versions, periodStart(month, periodStartDay)));
  }
  return out;
}

export interface AmountAlert {
  /** The median of the previous amounts, in minor units. */
  median: number;
  direction: 'high' | 'low';
}

/** Flags an amount far from the median of the previous amounts. Pure; the alert is never blocking. */
export function incomeAmountAlert(
  history: number[],
  amount: number | undefined,
  ratio = ALERT_RATIO,
): AmountAlert | undefined {
  if (amount === undefined || amount <= 0 || history.length < MIN_HISTORY) return undefined;
  const med = median(history);
  if (med <= 0) return undefined;
  if (amount > ratio * med) return { median: med, direction: 'high' };
  if (amount * ratio < med) return { median: med, direction: 'low' };
  return undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------------------------------------------

export type Cadence =
  // `earliest`: no fixed day, `day` is then the latest one.
  | { kind: 'monthly'; day: number; earliest?: number }
  | { kind: 'quarterly'; day: number; earliest?: number }
  | { kind: 'every'; n: number; day: number; earliest?: number }
  | { kind: 'yearly'; month: number; day: number }
  | { kind: 'once'; date: Day };

export interface IncomeRow {
  id: string;
  label: string;
  /** Amount in force today (minor units). */
  amount: number;
  cadence: Cadence;
}

export interface IncomeList {
  /** Income expected this month, all kinds together. */
  monthTotal: number;
  /** Of which one-off incomes. */
  oneOffInMonth: number;
  recurring: IncomeRow[];
  /** One-off incomes dated today or later. */
  upcoming: IncomeRow[];
}

export function cadenceOf(income: Income): Cadence {
  const day = income.dayOfMonth ?? dayOfMonthOf(income.start);
  const range = income.earliestDay === undefined ? {} : { earliest: income.earliestDay };
  switch (income.periodicity) {
    case 'one-off':
      return { kind: 'once', date: income.start };
    case 'quarterly':
      return { kind: 'quarterly', day, ...range };
    case 'every-n-months':
      return { kind: 'every', n: income.n ?? 1, day, ...range };
    case 'yearly':
      return { kind: 'yearly', month: Number(income.start.slice(5, 7)), day };
    default:
      return { kind: 'monthly', day, ...range };
  }
}

/** The incomes screen: this month's expected total, the recurring incomes and the one-offs still to come. */
export function incomeList(data: BudgetData, today: Day): IncomeList {
  const p = data.budget.periodStartDay;
  const month = currentMonth(data, today);
  const occurrences = occurrencesOf(data, periodStart(month, p), periodEnd(month, p)).filter(
    (o) => o.nature === 'income',
  );
  const oneOff = new Set(data.incomes.filter((r) => r.periodicity === 'one-off').map((r) => r.id));
  const row = (r: Income): IncomeRow => ({
    id: r.id,
    label: r.label,
    amount: amountAt(r.versions, today > r.start ? today : r.start),
    cadence: cadenceOf(r),
  });
  return {
    monthTotal: occurrences.reduce((s, o) => s + o.amount, 0),
    oneOffInMonth: occurrences
      .filter((o) => oneOff.has(o.itemId))
      .reduce((s, o) => s + o.amount, 0),
    recurring: data.incomes.filter((r) => r.periodicity !== 'one-off').map(row),
    upcoming: data.incomes
      .filter((r) => r.periodicity === 'one-off' && r.start >= today)
      .sort((a, b) => (a.start < b.start ? -1 : 1))
      .map(row),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Form
// ---------------------------------------------------------------------------------------------------------------

export type IncomeType = Income['type'];
export type IncomePeriodicity = Extract<
  Periodicity,
  'monthly' | 'quarterly' | 'yearly' | 'every-n-months' | 'one-off'
>;

export interface IncomeFormValues {
  label: string;
  type: IncomeType;
  /** Minor units; undefined while nothing valid is typed. */
  amount: number | undefined;
  periodicity: IncomePeriodicity;
  n?: number;
  /** The usual day, or the latest one with `earliestDay`. */
  day: number;
  /** Set when the income has no fixed day. */
  earliestDay?: number;
  start: Day;
  end?: Day;
}

/** The days proposed when an income turns out not to have a fixed one: a few days before the day it had. */
export const EARLIER_BY = 4;
export const proposedEarliest = (day: number): number =>
  day > EARLIER_BY ? day - EARLIER_BY : day - EARLIER_BY + 31;

/** Values of a new income (no amount: the user must type one) or of an existing one. */
export function incomeFormValues(income: Income | undefined, today: Day): IncomeFormValues {
  if (!income)
    return {
      label: '',
      type: 'base',
      amount: undefined,
      periodicity: 'monthly',
      day: dayOfMonthOf(today),
      start: today,
    };
  return {
    label: income.label,
    type: income.type,
    amount: amountAt(income.versions, today > income.start ? today : income.start),
    periodicity: income.periodicity as IncomePeriodicity,
    n: income.n,
    day: income.dayOfMonth ?? dayOfMonthOf(income.start),
    earliestDay: income.earliestDay,
    start: income.start,
    end: income.end,
  };
}

/** Keeps type and periodicity consistent: "Exceptionnel" is one-off, and a one-off is "Exceptionnel". */
export function withType(form: IncomeFormValues, type: IncomeType): IncomeFormValues {
  if (type === 'one-off') return { ...form, type, periodicity: 'one-off', end: undefined };
  const periodicity =
    form.periodicity === 'one-off' ? (type === 'bonus' ? 'yearly' : 'monthly') : form.periodicity;
  return { ...form, type, periodicity };
}

export function withPeriodicity(
  form: IncomeFormValues,
  periodicity: IncomePeriodicity,
): IncomeFormValues {
  if (periodicity === 'one-off') return { ...form, periodicity, type: 'one-off', end: undefined };
  return {
    ...form,
    periodicity,
    type: form.type === 'one-off' ? 'base' : form.type,
  };
}

export type IncomeError = 'label' | 'amount' | 'end';

export function validateIncomeForm(form: IncomeFormValues): IncomeError[] {
  const errors: IncomeError[] = [];
  if (form.label.trim() === '') errors.push('label');
  if (form.amount === undefined || form.amount <= 0) errors.push('amount');
  if (form.end !== undefined && form.end < form.start) errors.push('end');
  return errors;
}

/** An id from the label that no other income uses. */
export function newIncomeId(label: string, taken: string[]): string {
  return uniqueId(label, taken, 'income');
}

/**
 * The income to store. A new amount on an existing income becomes a new version from the current month (or from
 * the start, if later), so past months keep the amount they had; typing the amount in force changes nothing.
 */
export function buildIncome(
  form: IncomeFormValues,
  existing: Income | undefined,
  today: Day,
  takenIds: string[],
  periodStartDay = 1,
): Income {
  const amount = form.amount ?? 0;
  const oneOff = form.periodicity === 'one-off';
  const schedule = {
    label: form.label.trim(),
    type: form.type,
    periodicity: form.periodicity,
    ...(form.periodicity === 'every-n-months' ? { n: form.n ?? 1 } : {}),
    ...(oneOff ? {} : { dayOfMonth: form.day }),
    ...(oneOff || form.earliestDay === undefined ? {} : { earliestDay: form.earliestDay }),
    start: form.start,
    ...(form.end !== undefined && !oneOff ? { end: form.end } : {}),
  };
  if (!existing)
    return {
      id: newIncomeId(form.label, takenIds),
      ...schedule,
      versions: [{ effectiveFrom: form.start, amount }],
    };
  const versions = nextVersions(existing, form.start, amount, today, false, periodStartDay);
  return { id: existing.id, ...schedule, versions };
}

/**
 * Versions for a new start date. The amount in force at the start (the latest version on or before it, else the
 * first) becomes the first version, dated at the start; versions after the start are kept, sorted, one per day
 * (the later one wins). Versions before a start moved later are therefore not kept.
 */
export function moveStart(versions: AmountVersion[], start: Day): AmountVersion[] {
  const sorted = versions
    .map((v, i) => ({ v, i }))
    .sort((a, b) =>
      a.v.effectiveFrom < b.v.effectiveFrom
        ? -1
        : a.v.effectiveFrom > b.v.effectiveFrom
          ? 1
          : a.i - b.i,
    )
    .map((x) => x.v);
  const upToStart = sorted.filter((v) => v.effectiveFrom <= start);
  const base = upToStart[upToStart.length - 1] ?? sorted[0];
  if (!base) return [];
  const byDay = new Map<Day, AmountVersion>();
  for (const v of sorted) if (v !== base && v.effectiveFrom > start) byDay.set(v.effectiveFrom, v);
  return [{ ...base, effectiveFrom: start }, ...byDay.values()];
}

/**
 * A new amount becomes a version from the current month. Versions dated after that month are kept (a planned
 * raise is not erased by an edit) unless `replaceFuture` is set.
 */
export function nextVersions(
  existing: Income,
  start: Day,
  amount: number,
  today: Day,
  replaceFuture = false,
  periodStartDay = 1,
): AmountVersion[] {
  const moved = moveStart(existing.versions, start);
  const current = amountAt(moved, today > start ? today : start);
  if (current === amount) return moved;
  const thisMonth = periodStart(periodOf(today, periodStartDay), periodStartDay);
  const from = thisMonth > start ? thisMonth : start;
  return [
    ...moved.filter((v) => v.effectiveFrom < from),
    { effectiveFrom: from, amount },
    ...(replaceFuture ? [] : moved.filter((v) => v.effectiveFrom > from)),
  ];
}

export interface HistoryLine {
  amount: number;
  from: Month;
  /** Last month the amount applied; undefined for the amount in force. */
  to?: Month;
}

/** "décembre" for month 12. */
export function monthName(month: number, locale = 'fr-FR'): string {
  return new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2024, month - 1, 1, 12)),
  );
}

/** The amount history of an income, newest first ("2 400 € depuis janv. 2025", "2 250 € de janv. 2024 à déc. 2024"). */
export function historyLines(income: Income): HistoryLine[] {
  const sorted = [...income.versions].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1));
  return sorted
    .map((v, i): HistoryLine => {
      const next = sorted[i + 1];
      const from = monthOf(v.effectiveFrom);
      const before = next ? addMonths(monthOf(next.effectiveFrom), -1) : undefined;
      return { amount: v.amount, from, to: before !== undefined && before < from ? from : before };
    })
    .reverse();
}
