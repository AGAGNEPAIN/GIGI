import {
  EUR,
  addDays,
  addMonths,
  clampedDay,
  monthIndex,
  monthOf,
  periodOf,
  periodStart,
  shiftMonths,
  startOfMonth,
  type BudgetData,
  type Checkpoint,
  type Currency,
  type Day,
  type Income,
  type Item,
} from '../../../engine';
import { monthlyEquivalent } from '../../../engine/checks';
import { isPinRecord } from '../../../device/lock-core';
import type { LockSetup } from '../../../device/types';

/**
 * The onboarding state machine: what the user has answered so far, the order of the steps, the validation of each
 * step, and the conversion of the answers into a budget. Everything here is pure (no storage, no clock, no UI).
 * All amounts are minor units; "today" is always passed in.
 */

// ---------------------------------------------------------------------------------------------------------------
// Steps

/** The numbered funnel, in order: 5 steps after the welcome screen. */
export const MAIN_STEPS = [
  'intro-1',
  'balance',
  'income',
  'fixed-charges',
  'provision',
  'review',
] as const;
/** Screens outside the funnel: opened from the review ("Compléter plus tard"), they come back to the review. */
export const EXTRA_STEPS = ['language', 'lock', 'loans', 'annual', 'sharing', 'reminder'] as const;
/** Screens no longer part of the funnel and kept only so that old drafts and routes still resolve. */
const LEGACY_STEPS = ['intro-2', 'intro-3', 'month-start', 'variable'] as const;

export const STEP_ORDER = [
  'intro-1',
  'intro-2',
  'intro-3',
  'language',
  'lock',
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
  'review',
] as const;
export type StepId = (typeof STEP_ORDER)[number];

/** The progress bar counts the 5 numbered steps plus the arrival on the home screen: "Étape N sur 6". */
export const TOTAL_STEPS = 6;
/** Steps with a number in the progress bar (the welcome screen is step 0). */
const NUMBERED: StepId[] = MAIN_STEPS.filter((s) => !s.startsWith('intro-'));

const isIn = (list: readonly string[], step: StepId) => list.includes(step);
/** An annex screen (outside the funnel, reached from the review). */
export const isExtraStep = (step: StepId): boolean => isIn(EXTRA_STEPS, step);

export const OPTIONAL_STEPS: ReadonlySet<StepId> = new Set<StepId>([
  'lock',
  'variable',
  'loans',
  'annual',
  'sharing',
  'provision',
  'reminder',
]);

export const isStepId = (x: unknown): x is StepId =>
  typeof x === 'string' && (STEP_ORDER as readonly string[]).includes(x);

/** 1 to 5 for the numbered steps, undefined for the welcome screen and the annexes. */
export function stepNumber(step: StepId): number | undefined {
  const i = NUMBERED.indexOf(step);
  return i < 0 ? undefined : i + 1;
}

export function stepPath(step: StepId): string {
  return step.startsWith('intro-') ? `/onboarding/intro/${step.slice(6)}` : `/onboarding/${step}`;
}

/** The step after `step` in the funnel; an annex or a retired screen leads to the next funnel step (the review for an annex). */
export function nextStep(step: StepId): StepId | undefined {
  if (isExtraStep(step)) return 'review';
  return stepAfter(step, 1);
}
export function previousStep(step: StepId): StepId | undefined {
  if (isExtraStep(step)) return 'review';
  return stepAfter(step, -1);
}
/** Position in the old full order mapped onto the funnel: the funnel step that follows (dir 1) or precedes (-1). */
function stepAfter(step: StepId, dir: 1 | -1): StepId | undefined {
  const main = MAIN_STEPS as readonly StepId[];
  const at = main.indexOf(step);
  if (at >= 0) return main[at + dir];
  const old = STEP_ORDER.indexOf(step);
  const ahead = STEP_ORDER.slice(old + 1).find((s) => main.includes(s));
  const behind = STEP_ORDER.slice(0, old)
    .reverse()
    .find((s) => main.includes(s));
  return dir === 1 ? ahead : behind;
}

// ---------------------------------------------------------------------------------------------------------------
// Answers

export const LANGUAGES = ['fr', 'en'] as const;
export const CURRENCIES: Currency[] = [
  EUR,
  { code: 'USD', exponent: 2 },
  { code: 'GBP', exponent: 2 },
  { code: 'CHF', exponent: 2 },
  { code: 'CAD', exponent: 2 },
  { code: 'JPY', exponent: 0 },
];
/** Locales that decide how numbers are written: "1 234,56", "1,234.56", "1.234,56". */
export const NUMBER_FORMATS = ['fr-FR', 'en-US', 'de-DE'] as const;

export type EntryPeriodicity = 'monthly' | 'quarterly' | 'yearly';
export const ENTRY_PERIODICITIES: EntryPeriodicity[] = ['monthly', 'quarterly', 'yearly'];
export type LockChoice = 'biometric' | 'pin' | 'none';
/** Step name written in the draft by the import screens. */
export const IMPORT_STEP = 'import';

export interface IncomeEntry {
  id: string;
  label: string;
  amount: number;
  day: number;
  periodicity: EntryPeriodicity;
  /** Month (1 to 12) of the next due date: required when the periodicity is not monthly. */
  month?: number;
  type: 'base' | 'bonus';
}
export interface ChargeEntry {
  id: string;
  /** Set when the entry comes from a template (the row is checked in the list). */
  templateId?: string;
  label: string;
  category: string;
  amount: number;
  day: number;
  periodicity: EntryPeriodicity;
  /** Month (1 to 12) of the next due date: required when the periodicity is not monthly. */
  month?: number;
  /** True for an imported charge whose day of the month is still unknown (the user must pick it). */
  needsDay?: boolean;
}
export interface VariableEntry {
  id: string;
  templateId?: string;
  label: string;
  category: string;
  amount: number;
}
export interface AnnualEntry {
  id: string;
  label: string;
  category: string;
  amount: number;
  /** 1 to 12. */
  month: number;
  day: number;
  /** Number of monthly installments, or null for a single payment. */
  spread: number | null;
}
export interface ShareEntry {
  itemId: string;
  /** The other person's share, in basis points (the user's own share is the rest). */
  otherRateBp: number;
}

export interface OnboardingState {
  language: string;
  currency: Currency;
  numberFormat: string;
  lock: LockChoice;
  /**
   * The code collected on the lock step: only its salted hash (and the biometric credential id), never the clear PIN.
   * The lock is switched on with it when the onboarding is finished.
   */
  lockSetup?: LockSetup;
  /** Balance today, minor units; null until typed. */
  balance: number | null;
  incomes: IncomeEntry[];
  /** "first": the budget month starts on the 1st; "salary": on `day`, the arrival day of the main income. */
  monthStart: { mode: 'first' | 'salary'; day: number };
  charges: ChargeEntry[];
  variables: VariableEntry[];
  /** End date of a charge, by charge id. */
  ends: Record<string, Day>;
  annuals: AnnualEntry[];
  sharing: { enabled: boolean; person: string; shares: ShareEntry[] };
  /** Optional earlier balance (provision priming). */
  earlier: { amount: number; date: Day } | null;
  /** Optional chosen monthly amount for day-to-day spending (minor units); absent = measured from the balances. */
  livingMonthly?: number;
  /** `custom`: the day was picked by the user; otherwise the reminder follows the day of the main income. */
  reminder: { enabled: boolean; day: number; custom?: boolean };
  /** Counter for the ids of new entries. */
  seq: number;
  /** Ids of items of an existing budget that the onboarding does not manage (new ids never reuse them). */
  reservedIds: string[];
  /** "YYYY-MM-DDTHH:MM" of the last save, shown on the resume screen. */
  savedAt?: string;
}

/** Proposed values from the phone's locale ("fr-FR"): language, currency and number format. */
export function initialState(locale = 'fr-FR'): OnboardingState {
  const language = locale.slice(0, 2).toLowerCase();
  const region = locale.split('-')[1]?.toUpperCase();
  const byRegion: Record<string, string> = {
    US: 'USD',
    GB: 'GBP',
    CH: 'CHF',
    CA: 'CAD',
    JP: 'JPY',
  };
  const code = byRegion[region ?? ''] ?? 'EUR';
  const known = (NUMBER_FORMATS as readonly string[]).includes(locale);
  return {
    language: (LANGUAGES as readonly string[]).includes(language) ? language : 'fr',
    currency: CURRENCIES.find((c) => c.code === code) ?? EUR,
    numberFormat: known ? locale : language === 'en' ? 'en-US' : 'fr-FR',
    lock: 'biometric',
    balance: null,
    incomes: [],
    monthStart: { mode: 'salary', day: 1 },
    charges: [],
    variables: [],
    ends: {},
    annuals: [],
    sharing: { enabled: false, person: '', shares: [] },
    earlier: null,
    reminder: { enabled: true, day: 1 },
    seq: 1,
    reservedIds: [],
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Changing the answers (pure: each returns a new state)

const allIds = (s: OnboardingState): Set<string> =>
  new Set([
    ...s.incomes.map((e) => e.id),
    ...s.charges.map((e) => e.id),
    ...s.variables.map((e) => e.id),
    ...s.annuals.map((e) => e.id),
    ...s.reservedIds,
  ]);

/** A fresh id for a new entry, never equal to an id in use. */
export function withNewId(s: OnboardingState): { id: string; state: OnboardingState } {
  const used = allIds(s);
  let seq = s.seq;
  while (used.has(`onb-${seq}`)) seq++;
  return { id: `onb-${seq}`, state: { ...s, seq: seq + 1 } };
}

function upsert<T extends { id: string }>(
  s: OnboardingState,
  list: T[],
  entry: Omit<T, 'id'> & { id?: string },
): { list: T[]; state: OnboardingState; id: string } {
  if (entry.id !== undefined && list.some((e) => e.id === entry.id)) {
    const id = entry.id;
    return { list: list.map((e) => (e.id === id ? ({ ...entry, id } as T) : e)), state: s, id };
  }
  // A given id that is free is kept (seeds, tests); otherwise a fresh one is made.
  if (entry.id !== undefined && !allIds(s).has(entry.id))
    return { list: [...list, entry as T], state: s, id: entry.id };
  const { id, state } = withNewId(s);
  return { list: [...list, { ...entry, id } as T], state, id };
}

export function upsertIncome(
  s: OnboardingState,
  entry: Omit<IncomeEntry, 'id'> & { id?: string },
): OnboardingState {
  const r = upsert(s, s.incomes, entry);
  return { ...r.state, incomes: r.list };
}
export function removeIncome(s: OnboardingState, id: string): OnboardingState {
  return { ...s, incomes: s.incomes.filter((e) => e.id !== id) };
}

/** Drops the shares and the end date that belong to an item that no longer exists. */
function forget(s: OnboardingState, id: string): OnboardingState {
  const ends = { ...s.ends };
  delete ends[id];
  return {
    ...s,
    ends,
    sharing: { ...s.sharing, shares: s.sharing.shares.filter((x) => x.itemId !== id) },
  };
}

export function upsertCharge(
  s: OnboardingState,
  entry: Omit<ChargeEntry, 'id'> & { id?: string },
): OnboardingState {
  const r = upsert(s, s.charges, entry);
  return { ...r.state, charges: r.list };
}
export function removeCharge(s: OnboardingState, id: string): OnboardingState {
  return forget({ ...s, charges: s.charges.filter((e) => e.id !== id) }, id);
}
export function upsertVariable(
  s: OnboardingState,
  entry: Omit<VariableEntry, 'id'> & { id?: string },
): OnboardingState {
  const r = upsert(s, s.variables, entry);
  return { ...r.state, variables: r.list };
}
export function removeVariable(s: OnboardingState, id: string): OnboardingState {
  return forget({ ...s, variables: s.variables.filter((e) => e.id !== id) }, id);
}
export function upsertAnnual(
  s: OnboardingState,
  entry: Omit<AnnualEntry, 'id'> & { id?: string },
): OnboardingState {
  const r = upsert(s, s.annuals, entry);
  return { ...r.state, annuals: r.list };
}
export function removeAnnual(s: OnboardingState, id: string): OnboardingState {
  return forget({ ...s, annuals: s.annuals.filter((e) => e.id !== id) }, id);
}

/** Sets (or clears, with undefined) the end date of a charge. */
export function setEnd(s: OnboardingState, id: string, end: Day | undefined): OnboardingState {
  const ends = { ...s.ends };
  if (end === undefined) delete ends[id];
  else ends[id] = end;
  return { ...s, ends };
}

/** Sets (or removes, with undefined) the share of an item. */
export function setShare(
  s: OnboardingState,
  itemId: string,
  otherRateBp: number | undefined,
): OnboardingState {
  const rest = s.sharing.shares.filter((x) => x.itemId !== itemId);
  const shares = otherRateBp === undefined ? rest : [...rest, { itemId, otherRateBp }];
  return { ...s, sharing: { ...s.sharing, shares } };
}

/** Items the user can share: fixed charges, envelopes and annual expenses, in that order. */
export function shareableItems(
  s: OnboardingState,
): { id: string; label: string; amount: number; kind: 'charge' | 'variable' | 'annual' }[] {
  return [
    ...s.charges.map((e) => ({
      id: e.id,
      label: e.label,
      amount: e.amount,
      kind: 'charge' as const,
    })),
    ...s.variables.map((e) => ({
      id: e.id,
      label: e.label,
      amount: e.amount,
      kind: 'variable' as const,
    })),
    ...s.annuals.map((e) => ({
      id: e.id,
      label: e.label,
      amount: e.amount,
      kind: 'annual' as const,
    })),
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// Derived values

/** The main income: the first base income, else the first one. */
export function mainIncome(s: OnboardingState): IncomeEntry | undefined {
  return s.incomes.find((e) => e.type === 'base') ?? s.incomes[0];
}

/** The day proposed for the start of the budget month: the arrival day of the main income. */
export function proposedMonthStartDay(s: OnboardingState): number | undefined {
  return mainIncome(s)?.day;
}

/** The day of the monthly reminder: the one the user picked, else the arrival day of the main income. */
export const reminderDay = (s: OnboardingState): number =>
  s.reminder.custom ? s.reminder.day : (mainIncome(s)?.day ?? s.reminder.day);

export const incomePerMonth = (s: OnboardingState): number =>
  s.incomes.reduce((t, e) => t + monthlyEquivalent(e.amount, e.periodicity), 0);
export const fixedPerMonth = (s: OnboardingState): number =>
  s.charges.reduce((t, e) => t + monthlyEquivalent(e.amount, e.periodicity), 0);
export const variablePerMonth = (s: OnboardingState): number =>
  s.variables.reduce((t, e) => t + e.amount, 0);

/**
 * True as soon as any amount has been entered (balance, income, charge, envelope, annual expense, earlier balance,
 * share): the currency can no longer change, because the typed amounts would not be converted.
 */
export function hasAnyAmount(s: OnboardingState): boolean {
  return (
    s.balance !== null ||
    s.incomes.length > 0 ||
    s.charges.length > 0 ||
    s.variables.length > 0 ||
    s.annuals.length > 0 ||
    s.earlier !== null ||
    s.livingMonthly !== undefined ||
    s.sharing.shares.length > 0
  );
}

/** Latest day an earlier balance can have: at least 30 days and one calendar month back. */
export function latestEarlierDay(today: Day): Day {
  const a = addDays(today, -30);
  const b = shiftMonths(today, -1);
  return a < b ? a : b;
}

/** Next occurrence (strictly after today) of an annual expense on a month and day. */
export function nextAnnualDate(today: Day, month: number, day: number): Day {
  const year = Number(today.slice(0, 4));
  const mm = String(month).padStart(2, '0');
  const thisYear = clampedDay(`${year}-${mm}`, day);
  return thisYear > today ? thisYear : clampedDay(`${year + 1}-${mm}`, day);
}

const PERIODICITY_STEP: Record<EntryPeriodicity, number> = { monthly: 1, quarterly: 3, yearly: 12 };
/** Months between two occurrences of an entry of this periodicity. */
export const periodicityStep = (p: EntryPeriodicity): number => PERIODICITY_STEP[p];

export const isMonthNumber = (n: unknown): n is number =>
  Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 12;

/** True when the entry is not monthly and has no valid due month yet. */
export const needsMonth = (e: { periodicity: EntryPeriodicity; month?: number }): boolean =>
  e.periodicity !== 'monthly' && !isMonthNumber(e.month);

/**
 * First day of the month of the first due date on or after `anchor`, for a due month (1 to 12) and a day. The engine
 * places the occurrences of a quarterly or yearly entry at its start month plus multiples of the step, so this is the
 * start to give the entry.
 */
export function firstDueStart(anchor: Day, month: number, day: number, step = 12): Day {
  const year = Number(anchor.slice(0, 4));
  // The due months of the cycle are `month` + k * step months; take the first one whose due date is not before the anchor.
  for (let k = -Math.ceil(12 / step); k <= 2 * Math.ceil(12 / step); k++) {
    const due = addMonths(`${year}-${String(month).padStart(2, '0')}`, k * step);
    const date = clampedDay(due, day);
    if (date >= anchor) return startOfMonth(monthOf(date));
  }
  return startOfMonth(monthOf(clampedDay(`${year + 1}-${String(month).padStart(2, '0')}`, day)));
}

/** Start of an income or charge: the budget start, or the month of its first due date when it is not monthly. */
function entryStart(
  e: { periodicity: EntryPeriodicity; month?: number; day: number },
  budgetStart: Day,
  anchor: Day,
): Day {
  return e.periodicity === 'monthly' || !isMonthNumber(e.month)
    ? budgetStart
    : firstDueStart(anchor, e.month, e.day, e.periodicity === 'quarterly' ? 3 : 12);
}

/** The earlier balance, when it can really be used (valid date and amount). */
export function usableEarlier(
  s: OnboardingState,
  today: Day,
): { amount: number; date: Day } | undefined {
  const e = s.earlier;
  return e &&
    Number.isSafeInteger(e.amount) &&
    isDayString(e.date) &&
    e.date <= latestEarlierDay(today)
    ? e
    : undefined;
}

const isDayString = (x: unknown): x is Day =>
  typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);

// ---------------------------------------------------------------------------------------------------------------
// Validation (issue codes; the screens turn them into messages)

const MAX_AMOUNT = 10 ** 11;
export const okAmount = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n > 0 && n < MAX_AMOUNT;
const okDay = (n: unknown): boolean =>
  Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 31;

const validateAnnual = (e: AnnualEntry): boolean =>
  e.label.trim() !== '' &&
  okAmount(e.amount) &&
  Number.isInteger(e.month) &&
  e.month >= 1 &&
  e.month <= 12 &&
  okDay(e.day) &&
  (e.spread === null || (Number.isInteger(e.spread) && e.spread >= 2 && e.spread <= 24));

export type StepIssue =
  | 'language'
  | 'balance-missing'
  | 'income-missing'
  | 'income-invalid'
  | 'month-start-no-income'
  | 'charge-invalid'
  | 'charge-day-missing'
  | 'variable-invalid'
  | 'end-in-past'
  | 'annual-invalid'
  | 'share-person-missing'
  | 'share-rate-invalid'
  | 'earlier-too-recent'
  | 'earlier-amount-invalid'
  | 'reminder-day-invalid';

export function validateStep(step: StepId, s: OnboardingState, today: Day): StepIssue[] {
  const out: StepIssue[] = [];
  switch (step) {
    case 'language':
      if (
        !(LANGUAGES as readonly string[]).includes(s.language) ||
        !CURRENCIES.some((c) => c.code === s.currency.code) ||
        !(NUMBER_FORMATS as readonly string[]).includes(s.numberFormat)
      )
        out.push('language');
      break;
    case 'balance':
      if (
        s.balance === null ||
        !Number.isSafeInteger(s.balance) ||
        Math.abs(s.balance) >= MAX_AMOUNT
      )
        out.push('balance-missing');
      break;
    case 'income':
      if (s.incomes.length === 0) out.push('income-missing');
      else if (
        s.incomes.some(
          (e) => e.label.trim() === '' || !okAmount(e.amount) || !okDay(e.day) || needsMonth(e),
        )
      )
        out.push('income-invalid');
      break;
    case 'month-start':
      if (s.monthStart.mode === 'salary' && !mainIncome(s)) out.push('month-start-no-income');
      break;
    case 'fixed-charges':
      if (
        s.charges.some(
          (e) => e.label.trim() === '' || !okAmount(e.amount) || !okDay(e.day) || needsMonth(e),
        )
      )
        out.push('charge-invalid');
      if (s.charges.some((e) => e.needsDay === true)) out.push('charge-day-missing');
      break;
    case 'variable':
      if (s.variables.some((e) => e.label.trim() === '' || !okAmount(e.amount)))
        out.push('variable-invalid');
      break;
    case 'loans': {
      const firstDay = startOfMonth(monthOf(today));
      if (Object.values(s.ends).some((d) => !isDayString(d) || d < firstDay))
        out.push('end-in-past');
      break;
    }
    case 'annual':
      if (s.annuals.some((e) => !validateAnnual(e))) out.push('annual-invalid');
      break;
    case 'sharing':
      if (s.sharing.enabled && s.sharing.shares.length > 0) {
        if (s.sharing.person.trim() === '') out.push('share-person-missing');
        if (
          s.sharing.shares.some(
            (x) => !Number.isInteger(x.otherRateBp) || x.otherRateBp < 1 || x.otherRateBp > 9999,
          )
        )
          out.push('share-rate-invalid');
      }
      break;
    case 'provision':
      if (s.earlier) {
        if (!Number.isSafeInteger(s.earlier.amount) || Math.abs(s.earlier.amount) >= MAX_AMOUNT)
          out.push('earlier-amount-invalid');
        if (!isDayString(s.earlier.date) || s.earlier.date > latestEarlierDay(today))
          out.push('earlier-too-recent');
      }
      break;
    case 'reminder':
      if (s.reminder.enabled && !okDay(s.reminder.day)) out.push('reminder-day-invalid');
      break;
    default:
      break;
  }
  return out;
}

/** The steps to check before building the budget (the ones that can hold wrong or missing answers). */
const CHECKED: StepId[] = [
  'language',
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

/** The first step whose answers are missing or wrong, or undefined when the whole state is valid. */
export function firstIncompleteStep(s: OnboardingState, today: Day): StepId | undefined {
  return CHECKED.find((step) => validateStep(step, s, today).length > 0);
}

// ---------------------------------------------------------------------------------------------------------------
// Building the budget

const FIRST_CHECKPOINT = 'cp-start';
const EARLIER_CHECKPOINT = 'cp-earlier';

function uniqueId(base: string, taken: Set<string>): string {
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

/** An item the onboarding manages (and so rebuilds from the state): fixed charges and variable envelopes. */
export function isManagedItem(i: Item): boolean {
  return (
    (i.type === 'recurring' || i.type === 'variable') &&
    !i.spread &&
    (i.periodicity === 'monthly' || i.periodicity === 'quarterly' || i.periodicity === 'yearly')
  );
}
const isManagedIncome = (r: Income): boolean =>
  (r.type === 'base' || r.type === 'bonus') &&
  (r.periodicity === 'monthly' || r.periodicity === 'quarterly' || r.periodicity === 'yearly');

/**
 * The budget described by the answers. `state` must pass `firstIncompleteStep` (an incomplete state gives a
 * best-effort result that may be refused by `validateBudgetData`).
 *
 * With `existing` (the onboarding was started again from the settings) nothing is lost: the currency and the safety
 * settings stay, items and incomes keep their id, start and amount history (a changed amount adds a version from
 * today), items the onboarding does not manage and every checkpoint, closed month and event are kept, and the new
 * checkpoints are added.
 */
export function buildBudget(s: OnboardingState, today: Day, existing?: BudgetData): BudgetData {
  const earlier = usableEarlier(s, today);
  const anchor = earlier && earlier.date < today ? earlier.date : today;
  const periodStartDay =
    s.monthStart.mode === 'salary' ? (mainIncome(s)?.day ?? s.monthStart.day) : 1;
  // The budget starts with the budget period that contains the anchor (the calendar month when it starts on the 1st).
  const start = periodStart(periodOf(anchor, periodStartDay), periodStartDay);

  const incomes: Income[] = s.incomes.map((e) => {
    const from = entryStart(e, start, anchor);
    return {
      id: e.id,
      label: e.label.trim(),
      type: e.type,
      periodicity: e.periodicity,
      dayOfMonth: e.day,
      start: from,
      versions: [{ effectiveFrom: from, amount: e.amount }],
    };
  });

  const items: Item[] = [];
  const shareOf = (id: string) => s.sharing.shares.find((x) => x.itemId === id);
  const shared = s.sharing.enabled && s.sharing.person.trim() !== '';
  const withSharing = (item: Item): Item => {
    const share = shared ? shareOf(item.id) : undefined;
    return share
      ? {
          ...item,
          sharing: {
            person: s.sharing.person.trim(),
            rateBp: share.otherRateBp,
            start: item.start,
          },
        }
      : item;
  };
  for (const e of s.charges) {
    const end = s.ends[e.id];
    const from = entryStart(e, start, anchor);
    // A charge that ends before its first due date never costs anything: it is left out.
    if (end !== undefined && end >= start && end < from) continue;
    items.push(
      withSharing({
        id: e.id,
        label: e.label.trim(),
        category: e.category,
        type: 'recurring',
        periodicity: e.periodicity,
        dayOfMonth: e.day,
        start: from,
        ...(end !== undefined && end >= start ? { end } : {}),
        versions: [{ effectiveFrom: from, amount: e.amount }],
      }),
    );
  }
  for (const e of s.variables)
    items.push(
      withSharing({
        id: e.id,
        label: e.label.trim(),
        category: e.category,
        type: 'variable',
        periodicity: 'monthly',
        start,
        versions: [{ effectiveFrom: start, amount: e.amount }],
      }),
    );
  for (const e of s.annuals) {
    const date = nextAnnualDate(today, e.month, e.day);
    items.push(
      withSharing({
        id: e.id,
        label: e.label.trim(),
        category: e.category,
        type: 'one-off',
        periodicity: 'one-off',
        dayOfMonth: e.day,
        start: date,
        versions: [{ effectiveFrom: date, amount: e.amount }],
        ...(e.spread !== null ? { spread: { installments: e.spread } } : {}),
      }),
    );
  }

  const prevItems = new Map(existing?.items.map((i) => [i.id, i]));
  const prevIncomes = new Map(existing?.incomes.map((i) => [i.id, i]));
  const mergedItems = items.map((i) => {
    const old = prevItems.get(i.id);
    return old ? mergeSchedule(old, i, today) : i;
  });
  const mergedIncomes = incomes.map((i) => {
    const old = prevIncomes.get(i.id);
    return old ? mergeSchedule(old, i, today) : i;
  });
  const keptItems = (existing?.items ?? []).filter((i) => !isManagedItem(i));
  const keptIncomes = (existing?.incomes ?? []).filter((r) => !isManagedIncome(r));

  const taken = new Set((existing?.checkpoints ?? []).map((c) => c.id));
  const added: Checkpoint[] = [];
  if (s.balance !== null)
    added.push({ id: uniqueId(FIRST_CHECKPOINT, taken), date: today, amount: s.balance });
  if (earlier && earlier.date < today)
    added.push({
      id: uniqueId(EARLIER_CHECKPOINT, taken),
      date: earlier.date,
      amount: earlier.amount,
    });
  const addedDates = new Set(added.map((c) => c.date));
  const checkpoints = [
    ...(existing?.checkpoints ?? []).filter((c) => !addedDates.has(c.date)),
    ...added,
  ];

  const finalItems = [...mergedItems, ...keptItems];
  const itemIds = new Set(finalItems.map((i) => i.id));
  return {
    budget: {
      currency: existing?.budget.currency ?? s.currency,
      startMonth: existing?.budget.startMonth ?? periodOf(anchor, periodStartDay),
      periodStartDay,
      minBalance: existing?.budget.minBalance ?? 0,
      overdraft: existing?.budget.overdraft ?? 0,
      provisionEnabled: existing?.budget.provisionEnabled ?? true,
      ...((s.livingMonthly ?? existing?.budget.untrackedMonthly) !== undefined
        ? { untrackedMonthly: (s.livingMonthly ?? existing?.budget.untrackedMonthly)! }
        : {}),
    },
    items: finalItems,
    incomes: [...mergedIncomes, ...keptIncomes],
    checkpoints,
    closedMonths: existing?.closedMonths ?? [],
    events: (existing?.events ?? []).map((ev) => ({
      ...ev,
      activates: ev.activates.filter((id) => itemIds.has(id)),
      stops: ev.stops.filter((id) => itemIds.has(id)),
    })),
    actuals: (existing?.actuals ?? []).filter((a) => itemIds.has(a.itemId)),
    scenarios: (existing?.scenarios ?? []).map((s) => ({
      ...s,
      remove: s.remove.filter((id) => itemIds.has(id)),
      changes: s.changes.filter((c) => itemIds.has(c.itemId)),
    })),
  };
}

/** Keeps the history of an item that already exists: same start, and a new amount becomes a version from today. */
function mergeSchedule<T extends Item | Income>(old: T, next: T, today: Day): T {
  const before = latestVersionAmount(old);
  const after = latestVersionAmount(next);
  // The old start is kept only while the occurrences stay on the same cycle (same periodicity, same due month).
  const sameCycle =
    old.periodicity === next.periodicity &&
    (old.periodicity === 'monthly' ||
      (monthIndex(monthOf(old.start)) - monthIndex(monthOf(next.start))) %
        (STEP_MONTHS[old.periodicity] ?? 1) ===
        0);
  return {
    ...next,
    start: sameCycle ? old.start : next.start,
    versions:
      before === after ? old.versions : [...old.versions, { effectiveFrom: today, amount: after }],
  };
}
const STEP_MONTHS: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12 };
function latestVersionAmount(x: Item | Income): number {
  let best = x.versions[0]!;
  for (const v of x.versions) if (v.effectiveFrom >= best.effectiveFrom) best = v;
  return best.amount;
}

/**
 * The answers that describe an existing budget, for the onboarding started again from the settings. Only what the
 * onboarding manages is read back (incomes, fixed charges, envelopes, end dates, shares, month start); the balance is
 * left empty because it has to be today's.
 */
export function stateFromBudget(
  data: BudgetData,
  settings: { language: string; lockEnabled: boolean; reminderDay?: number; numberFormat?: string },
  locale = 'fr-FR',
  /** Tells which template a label belongs to (so the row of that template shows as checked). */
  templateOf: (label: string, kind: 'fixed' | 'variable') => string | undefined = () => undefined,
  /** Today, to read the due month of a quarterly charge as its next one (else the month of its start). */
  today?: Day,
): OnboardingState {
  const base = initialState(locale);
  const usedTemplates = new Set<string>();
  const template = (label: string, kind: 'fixed' | 'variable') => {
    const id = templateOf(label, kind);
    if (id === undefined || usedTemplates.has(`${kind}:${id}`)) return {};
    usedTemplates.add(`${kind}:${id}`);
    return { templateId: id };
  };
  const incomes = data.incomes.filter(isManagedIncome);
  const items = data.items.filter(isManagedItem);
  const shares: ShareEntry[] = [];
  let person = '';
  for (const i of items) {
    if (i.sharing) {
      person = person || i.sharing.person;
      shares.push({ itemId: i.id, otherRateBp: i.sharing.rateBp });
    }
  }
  const ends: Record<string, Day> = {};
  for (const i of items) if (i.type === 'recurring' && i.end) ends[i.id] = i.end;
  const main = incomes.find((r) => r.type === 'base') ?? incomes[0];
  const dueMonth = (x: Item | Income): { month?: number } => {
    if (x.periodicity === 'monthly') return {};
    const step = STEP_MONTHS[x.periodicity] ?? 1;
    let m = monthOf(x.start);
    // The next due month on or after today (never before the start).
    if (today !== undefined)
      while (clampedDay(m, x.dayOfMonth ?? 1) < today) m = addMonths(m, step);
    return { month: Number(m.slice(5, 7)) };
  };
  const p = data.budget.periodStartDay;
  return {
    ...base,
    language: (LANGUAGES as readonly string[]).includes(settings.language)
      ? settings.language
      : base.language,
    currency: data.budget.currency,
    numberFormat: (NUMBER_FORMATS as readonly string[]).includes(settings.numberFormat as string)
      ? (settings.numberFormat as string)
      : base.numberFormat,
    lock: settings.lockEnabled ? 'biometric' : 'none',
    incomes: incomes.map((r) => ({
      id: r.id,
      label: r.label,
      amount: latestVersionAmount(r),
      day: r.dayOfMonth ?? 1,
      periodicity: r.periodicity as EntryPeriodicity,
      ...dueMonth(r),
      type: r.type as 'base' | 'bonus',
    })),
    monthStart: { mode: p > 1 ? 'salary' : 'first', day: p > 1 ? p : (main?.dayOfMonth ?? 1) },
    charges: items
      .filter((i) => i.type === 'recurring')
      .map((i) => ({
        id: i.id,
        ...template(i.label, 'fixed'),
        label: i.label,
        category: i.category,
        amount: latestVersionAmount(i),
        day: i.dayOfMonth ?? 1,
        periodicity: i.periodicity as EntryPeriodicity,
        ...dueMonth(i),
      })),
    variables: items
      .filter((i) => i.type === 'variable')
      .map((i) => ({
        id: i.id,
        ...template(i.label, 'variable'),
        label: i.label,
        category: i.category,
        amount: latestVersionAmount(i),
      })),
    ends,
    sharing: { enabled: shares.length > 0, person, shares },
    reminder: {
      enabled: settings.reminderDay !== undefined,
      day: settings.reminderDay ?? 1,
      ...(settings.reminderDay !== undefined ? { custom: true } : {}),
    },
    reservedIds: [
      ...data.items.filter((i) => !isManagedItem(i)).map((i) => i.id),
      ...data.incomes.filter((r) => !isManagedIncome(r)).map((r) => r.id),
    ],
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Draft (de)serialization: a stored draft may come from an older version or be damaged, so it is read defensively.

type Rec = Record<string, unknown>;
const isRec = (x: unknown): x is Rec => typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown, d = ''): string => (typeof x === 'string' ? x : d);
const int = (x: unknown, d: number): number => (Number.isSafeInteger(x) ? (x as number) : d);
const list = (x: unknown): Rec[] => (Array.isArray(x) ? x.filter(isRec) : []);
const periodicity = (x: unknown): EntryPeriodicity =>
  (ENTRY_PERIODICITIES as unknown[]).includes(x) ? (x as EntryPeriodicity) : 'monthly';

/** Reads a stored draft state; anything missing or malformed falls back to the proposed value. */
export function sanitizeState(raw: unknown, locale = 'fr-FR'): OnboardingState {
  const d = initialState(locale);
  if (!isRec(raw)) return d;
  const rawCurrency = raw.currency;
  const cur = isRec(rawCurrency) ? CURRENCIES.find((c) => c.code === rawCurrency.code) : undefined;
  const sharing = isRec(raw.sharing) ? raw.sharing : {};
  const earlier = isRec(raw.earlier) ? raw.earlier : undefined;
  const reminder = isRec(raw.reminder) ? raw.reminder : {};
  const monthStart = isRec(raw.monthStart) ? raw.monthStart : {};
  const rawSetup = raw.lockSetup;
  const lockSetup: LockSetup | undefined =
    isRec(rawSetup) && isPinRecord(rawSetup.pin)
      ? {
          pin: {
            salt: rawSetup.pin.salt,
            hash: rawSetup.pin.hash,
            iterations: rawSetup.pin.iterations,
          },
          ...(typeof rawSetup.credentialId === 'string'
            ? { credentialId: rawSetup.credentialId }
            : {}),
        }
      : undefined;
  const ends: Record<string, Day> = {};
  if (isRec(raw.ends))
    for (const [k, v] of Object.entries(raw.ends)) if (isDayString(v)) ends[k] = v;
  return {
    language: (LANGUAGES as readonly string[]).includes(raw.language as string)
      ? (raw.language as string)
      : d.language,
    currency: cur ?? d.currency,
    numberFormat: (NUMBER_FORMATS as readonly string[]).includes(raw.numberFormat as string)
      ? (raw.numberFormat as string)
      : d.numberFormat,
    lock: (['biometric', 'pin', 'none'] as unknown[]).includes(raw.lock)
      ? (raw.lock as LockChoice)
      : d.lock,
    ...(lockSetup ? { lockSetup } : {}),
    balance: Number.isSafeInteger(raw.balance) ? (raw.balance as number) : null,
    incomes: list(raw.incomes).map((e) => ({
      id: str(e.id),
      label: str(e.label),
      amount: int(e.amount, 0),
      day: int(e.day, 1),
      periodicity: periodicity(e.periodicity),
      ...(isMonthNumber(e.month) ? { month: e.month } : {}),
      type: e.type === 'bonus' ? 'bonus' : 'base',
    })),
    monthStart: {
      mode: monthStart.mode === 'salary' ? 'salary' : 'first',
      day: int(monthStart.day, 1),
    },
    charges: list(raw.charges).map((e) => ({
      id: str(e.id),
      ...(typeof e.templateId === 'string' ? { templateId: e.templateId } : {}),
      label: str(e.label),
      category: str(e.category),
      amount: int(e.amount, 0),
      day: int(e.day, 1),
      periodicity: periodicity(e.periodicity),
      ...(isMonthNumber(e.month) ? { month: e.month } : {}),
      ...(e.needsDay === true ? { needsDay: true } : {}),
    })),
    variables: list(raw.variables).map((e) => ({
      id: str(e.id),
      ...(typeof e.templateId === 'string' ? { templateId: e.templateId } : {}),
      label: str(e.label),
      category: str(e.category),
      amount: int(e.amount, 0),
    })),
    ends,
    annuals: list(raw.annuals).map((e) => ({
      id: str(e.id),
      label: str(e.label),
      category: str(e.category),
      amount: int(e.amount, 0),
      month: int(e.month, 1),
      day: int(e.day, 1),
      spread: Number.isSafeInteger(e.spread) ? (e.spread as number) : null,
    })),
    sharing: {
      enabled: sharing.enabled === true,
      person: str(sharing.person),
      shares: list(sharing.shares).map((x) => ({
        itemId: str(x.itemId),
        otherRateBp: int(x.otherRateBp, 5000),
      })),
    },
    earlier:
      earlier && Number.isSafeInteger(earlier.amount) && isDayString(earlier.date)
        ? { amount: earlier.amount as number, date: earlier.date }
        : null,
    ...(Number.isSafeInteger(raw.livingMonthly) && (raw.livingMonthly as number) >= 0
      ? { livingMonthly: raw.livingMonthly as number }
      : {}),
    reminder: {
      enabled: reminder.enabled !== false,
      day: int(reminder.day, 1),
      ...(reminder.custom === true ? { custom: true } : {}),
    },
    seq: Math.max(1, int(raw.seq, 1)),
    reservedIds: Array.isArray(raw.reservedIds)
      ? raw.reservedIds.filter((x): x is string => typeof x === 'string')
      : [],
    ...(typeof raw.savedAt === 'string' ? { savedAt: raw.savedAt } : {}),
  };
}

/** The step stored in a draft, or the first numbered step when unknown. */
export function sanitizeStep(raw: unknown): StepId {
  if (raw === IMPORT_STEP) return 'fixed-charges';
  if (!isStepId(raw) || raw.startsWith('intro-')) return 'balance';
  // A step that left the funnel resumes on the funnel step that followed it; an annex resumes as it is.
  return isIn(LEGACY_STEPS, raw) || isExtraStep(raw) ? (stepAfter(raw, 1) ?? 'balance') : raw;
}

// ---------------------------------------------------------------------------------------------------------------
// Import draft: written by the import screens when there is no budget yet.

const IMPORTED_ID = /^imported-\d+$/;

/** The raw items of an import draft state ({ items, needsDay }), or an empty list. */
function importedItems(raw: unknown): Rec[] {
  return isRec(raw) ? list(raw.items) : [];
}

/**
 * Adds the imported items to the answers as fixed charges whose day is missing. Charges of an earlier import
 * (ids "imported-N") are replaced; every other answer is kept. Amounts are read as positive minor units.
 */
export function mergeImportedItems(s: OnboardingState, raw: unknown): OnboardingState {
  const rawItems = importedItems(raw);
  const flagged = new Set(
    isRec(raw) && Array.isArray(raw.needsDay)
      ? raw.needsDay.filter((x): x is string => typeof x === 'string')
      : rawItems.map((e) => str(e.id)),
  );
  const imported: ChargeEntry[] = [];
  for (const e of rawItems) {
    const id = str(e.id);
    if (id === '') continue;
    const hasDay = Number.isInteger(e.dayOfMonth) && !flagged.has(id);
    imported.push({
      id,
      label: str(e.label),
      category: str(e.category, 'imported'),
      amount: Math.abs(int(Array.isArray(e.versions) ? firstAmount(e.versions) : e.amount, 0)),
      day: hasDay ? (e.dayOfMonth as number) : 1,
      periodicity: 'monthly',
      ...(hasDay ? {} : { needsDay: true }),
    });
  }
  if (imported.length === 0) return s;
  const importedIds = new Set(imported.map((c) => c.id));
  const kept = s.charges.filter((c) => !IMPORTED_ID.test(c.id) && !importedIds.has(c.id));
  const dropped = s.charges.filter((c) => IMPORTED_ID.test(c.id) && !importedIds.has(c.id));
  let next: OnboardingState = {
    ...s,
    charges: [...imported, ...kept],
    reservedIds: s.reservedIds.filter((id) => !importedIds.has(id)),
  };
  for (const c of dropped) next = forget(next, c.id);
  return next;
}

function firstAmount(versions: unknown[]): unknown {
  const v = versions.find(isRec);
  return isRec(v) ? v.amount : undefined;
}

/** True when a stored draft was written by the import screens. */
export const isImportDraft = (draft: { step: string } | undefined): boolean =>
  draft?.step === IMPORT_STEP;

/** The state described by a draft: an import draft adds its charges to the answers it may carry. */
export function stateFromDraft(
  draft: { step: string; state: unknown },
  locale = 'fr-FR',
): OnboardingState {
  const base = sanitizeState(draft.state, locale);
  return isImportDraft(draft) ? mergeImportedItems(base, draft.state) : base;
}

// ---------------------------------------------------------------------------------------------------------------
// Skipping a step

/** What "Passer" does to a step: its partial or invalid answers are discarded, so it can never block the review. */
export function skipStep(s: OnboardingState, step: StepId, today: Day): OnboardingState {
  switch (step) {
    case 'lock':
      return { ...s, lock: 'none', lockSetup: undefined };
    case 'provision': {
      // "Je ne sais pas encore": no earlier balance and no envelope, the rhythm is measured from the balances.
      const next = { ...s, earlier: null };
      delete next.livingMonthly;
      return next;
    }
    case 'sharing':
      return { ...s, sharing: { enabled: false, person: '', shares: [] } };
    case 'reminder':
      return { ...s, reminder: { ...s.reminder, enabled: false } };
    case 'variable': {
      const variables = s.variables.filter((e) => e.label.trim() !== '' && okAmount(e.amount));
      return { ...s, variables };
    }
    case 'annual': {
      const ok = (e: AnnualEntry) => validateAnnual(e);
      return { ...s, annuals: s.annuals.filter(ok) };
    }
    case 'loans': {
      const first = startOfMonth(monthOf(today));
      const ends = Object.fromEntries(
        Object.entries(s.ends).filter(([, d]) => isDayString(d) && d >= first),
      );
      return { ...s, ends };
    }
    default:
      return s;
  }
}
