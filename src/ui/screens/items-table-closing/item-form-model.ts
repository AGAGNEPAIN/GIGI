import {
  Money,
  addMonths,
  balanceAt,
  dayOfMonthOf,
  endOfMonth,
  monthOf,
  occurrencesBetween,
  occurrencesIn,
  periodEnd,
  periodOf,
  periodStart,
  shiftMonths,
  startOfMonth,
  validateBudgetData,
  withAdjustedSavings,
  type AmountVersion,
  type BudgetData,
  type Day,
  type Item,
  type ItemType,
  type Month,
  type Periodicity,
} from '../../../engine';
import { parseAmount } from '../../../import-export';

const EXPONENT = 2;

/** An item as stored (the optional savings goal, in minor units, is `Item.goal`). */
export type StoredItem = Item;

export interface ItemFormValues {
  label: string;
  category: string;
  type: ItemType;
  /** Text of the amount field (the amount of the latest version). */
  amountText: string;
  periodicity: Periodicity;
  everyNText: string;
  /** Mandatory except for variable and one-off items (a one-off item has a date). */
  dayOfMonth: number | undefined;
  start: Day;
  end: Day | undefined;
  spreadOn: boolean;
  installmentsText: string;
  shared: boolean;
  person: string;
  /** The user's own share, in percent ("50"). */
  myShareText: string;
  goalText: string;
  /** Savings: the amount is a default that the projection may lower. */
  adjustable: boolean;
  /** Amount history of an existing item; empty for a new one. */
  versions: AmountVersion[];
}

export type FieldKey =
  | 'label'
  | 'category'
  | 'amount'
  | 'day'
  | 'everyN'
  | 'end'
  | 'installments'
  | 'person'
  | 'share'
  | 'goal';
/** Errors by field: the value is the message key (under "error."). */
export type FormErrors = Partial<Record<FieldKey, string>>;

// ---------- Amounts and percentages

/** Minor units of a typed amount ("1 200", "12,5"); undefined when it is not a positive-or-zero amount. */
export function parseMoney(text: string): number | undefined {
  const units = parseAmount(text.trim(), EXPONENT);
  return units === undefined || units < 0 ? undefined : units + 0;
}

/** "600" for a whole amount, "12,50" otherwise (the text of an amount field). */
export function amountToText(units: number): string {
  const abs = Math.abs(units);
  const whole = Math.trunc(abs / 10 ** EXPONENT);
  const cents = abs % 10 ** EXPONENT;
  const sign = units < 0 ? '-' : '';
  return cents === 0
    ? `${sign}${whole}`
    : `${sign}${whole},${String(cents).padStart(EXPONENT, '0')}`;
}

/** Basis points of a typed percentage ("50", "33,5 %"); undefined outside 0..100. */
export function parsePercent(text: string): number | undefined {
  const bp = parseAmount(text.replace('%', '').trim(), EXPONENT);
  return bp === undefined || bp < 0 || bp > 10000 ? undefined : bp + 0;
}

/** What the user pays of a shared amount: the total minus the other person's reimbursement (as the engine splits it). */
export function myShareAmount(amount: number, rateBp: number): number {
  const theirs = Money.fromMinorUnits(amount).allocate([10000 - rateBp, rateBp])[1]!.minorUnits;
  return amount - theirs;
}

// ---------- Amount history

export interface HistoryEntry {
  amount: number;
  from: Day;
  /** Last day of validity (the day before the next change); absent for the current amount. */
  to?: Day;
}

const sortAsc = (v: AmountVersion[]): AmountVersion[] =>
  [...v].sort((a, b) =>
    a.effectiveFrom < b.effectiveFrom ? -1 : a.effectiveFrom > b.effectiveFrom ? 1 : 0,
  );

/** The history, most recent first, each entry with the day it stops applying. */
export function historyView(versions: AmountVersion[]): HistoryEntry[] {
  const asc = sortAsc(versions);
  return asc
    .map((v, i) => {
      const next = asc[i + 1];
      const entry: HistoryEntry = { amount: v.amount, from: v.effectiveFrom };
      if (next) entry.to = dayBefore(next.effectiveFrom);
      return entry;
    })
    .reverse();
}

function dayBefore(day: Day): Day {
  // The previous civil day, without Date: first of the month goes to the last day of the previous month.
  const d = dayOfMonthOf(day);
  if (d > 1) return `${monthOf(day)}-${String(d - 1).padStart(2, '0')}`;
  return endOfMonth(addMonths(monthOf(day), -1));
}

/** Adds a change of amount at a date without touching earlier versions; a change at an existing date replaces it. */
export function addVersion(versions: AmountVersion[], from: Day, amount: number): AmountVersion[] {
  return sortAsc([
    ...versions.filter((v) => v.effectiveFrom !== from),
    { effectiveFrom: from, amount },
  ]);
}

/** Removes a change; the first version (the original amount) can never be removed. */
export function removeVersion(versions: AmountVersion[], from: Day): AmountVersion[] {
  const asc = sortAsc(versions);
  if (asc.length <= 1 || asc[0]!.effectiveFrom === from) return asc;
  return asc.filter((v) => v.effectiveFrom !== from);
}

export const latestAmount = (versions: AmountVersion[]): number | undefined =>
  sortAsc(versions).at(-1)?.amount;

/**
 * Adds a change of amount to the form. The amount field always shows the latest version, so when the change becomes
 * the latest one the field follows it (otherwise saving would overwrite the new amount with the old text).
 */
export function withAddedChange(v: ItemFormValues, from: Day, amount: number): ItemFormValues {
  const versions = addVersion(v.versions, from, amount);
  const latest = versions.at(-1)!;
  return {
    ...v,
    versions,
    amountText: latest.effectiveFrom === from ? amountToText(amount) : v.amountText,
  };
}

/** Removes a change; the amount field follows the new latest version. */
export function withRemovedChange(v: ItemFormValues, from: Day): ItemFormValues {
  const versions = removeVersion(v.versions, from);
  const latest = versions.at(-1);
  return {
    ...v,
    versions,
    amountText:
      latest && versions.length !== v.versions.length ? amountToText(latest.amount) : v.amountText,
  };
}

// ---------- Query parameters from the "Simuler" screen

export interface Prefill {
  /** Minor units. */
  amount?: number;
  date?: Day;
  mode?: 'once' | 'recurring' | 'spread';
  installments?: number;
  /** Optional text prefill (a label and a category) for links that already know them. */
  label?: string;
  category?: string;
  /** Savings goal, in minor units. */
  goal?: number;
}

/** Bounds of the number of installments of a spread one-off item (the engine accepts 1..120). */
export const MIN_INSTALLMENTS = 2;
export const MAX_INSTALLMENTS = 120;

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Reads `amount`, `date`, `mode` and `installments`; anything invalid is ignored. */
export function parsePrefill(query: Record<string, string | undefined>): Prefill {
  const out: Prefill = {};
  const amount =
    query.amount !== undefined && /^\d+$/.test(query.amount) ? Number(query.amount) : NaN;
  if (Number.isSafeInteger(amount)) out.amount = amount;
  if (query.date && DAY.test(query.date) && isRealDay(query.date)) out.date = query.date;
  if (query.mode === 'once' || query.mode === 'recurring' || query.mode === 'spread')
    out.mode = query.mode;
  const n =
    query.installments !== undefined && /^\d+$/.test(query.installments)
      ? Number(query.installments)
      : NaN;
  if (Number.isSafeInteger(n) && n >= MIN_INSTALLMENTS && n <= MAX_INSTALLMENTS)
    out.installments = n;
  if (query.label?.trim()) out.label = query.label.trim().slice(0, 80);
  if (query.category?.trim()) out.category = query.category.trim().slice(0, 40);
  const goal = query.goal !== undefined && /^\d+$/.test(query.goal) ? Number(query.goal) : NaN;
  if (Number.isSafeInteger(goal) && goal > 0) out.goal = goal;
  return out;
}

function isRealDay(day: Day): boolean {
  return endOfMonth(monthOf(day)) >= day;
}

/** The query string that carries the simulation parameters to the next screen ("" when none). */
export function prefillQuery(query: Record<string, string | undefined>): string {
  const p = new URLSearchParams();
  for (const k of ['from', 'amount', 'date', 'mode', 'installments', 'label', 'category', 'goal'])
    if (query[k] !== undefined) p.set(k, query[k]!);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** Where "Annuler" leads from the type choice: back to "Simuler" (with its inputs) when it came from there. */
export function cancelTarget(query: Record<string, string | undefined>): string {
  if (query.from !== 'simulate') return '/table';
  const p = new URLSearchParams();
  for (const k of ['amount', 'date', 'mode', 'installments'])
    if (query[k] !== undefined) p.set(k, query[k]!);
  const s = p.toString();
  return s ? `/simulate?${s}` : '/simulate';
}

// ---------- Building and checking the form values

const EVERY_N_DEFAULT = '2';

export function newValues(
  type: ItemType,
  today: Day,
  category: string,
  prefill: Prefill = {},
): ItemFormValues {
  // A savings plan counts whole months: it starts on the first of the month of the chosen day.
  const start =
    prefill.date !== undefined && type === 'savings'
      ? startOfMonth(monthOf(prefill.date))
      : (prefill.date ?? today);
  const v: ItemFormValues = {
    label: prefill.label ?? '',
    category: prefill.category ?? category,
    type,
    amountText: prefill.amount !== undefined ? amountToText(prefill.amount) : '',
    periodicity: type === 'one-off' ? 'one-off' : 'monthly',
    everyNText: EVERY_N_DEFAULT,
    dayOfMonth: undefined,
    start,
    end: undefined,
    spreadOn: false,
    installmentsText: '3',
    shared: false,
    person: '',
    myShareText: '50',
    goalText: prefill.goal !== undefined && type === 'savings' ? amountToText(prefill.goal) : '',
    adjustable: true,
    versions: [],
  };
  if (prefill.date && (type === 'recurring' || type === 'savings'))
    v.dayOfMonth = dayOfMonthOf(prefill.date);
  if (type === 'one-off' && prefill.mode === 'spread' && (prefill.installments ?? 0) >= 2) {
    v.spreadOn = true;
    v.installmentsText = String(prefill.installments);
  }
  if (type === 'recurring' && prefill.mode === 'recurring' && (prefill.installments ?? 0) >= 2)
    v.end = shiftMonths(start, prefill.installments! - 1);
  return v;
}

export function valuesFromItem(item: StoredItem): ItemFormValues {
  const rate = item.sharing?.rateBp;
  return {
    label: item.label,
    category: item.category,
    type: item.type,
    amountText: amountToText(latestAmount(item.versions) ?? 0),
    periodicity: item.periodicity,
    everyNText: item.n !== undefined ? String(item.n) : EVERY_N_DEFAULT,
    dayOfMonth: item.dayOfMonth,
    start: item.start,
    end: item.end,
    spreadOn: item.spread !== undefined,
    installmentsText: item.spread ? String(item.spread.installments) : '3',
    shared: item.sharing !== undefined,
    person: item.sharing?.person ?? '',
    myShareText: amountToText(rate === undefined ? 5000 : 10000 - rate),
    goalText: item.goal !== undefined ? amountToText(item.goal) : '',
    adjustable: item.fixedAmount !== true,
    versions: sortAsc(item.versions),
  };
}

/** Changes the type and keeps the other fields coherent with it (a variable item has no day; a one-off has a date). */
export function withType(v: ItemFormValues, type: ItemType): ItemFormValues {
  const next: ItemFormValues = { ...v, type };
  if (type === 'one-off') {
    next.periodicity = 'one-off';
    next.end = undefined;
    next.dayOfMonth = undefined;
  } else {
    if (v.periodicity === 'one-off') next.periodicity = 'monthly';
    next.spreadOn = false;
  }
  if (type === 'variable') {
    next.dayOfMonth = undefined;
    next.periodicity = 'monthly';
  }
  if (type === 'savings') {
    next.shared = false;
    if (next.category === '') next.category = v.category;
  }
  return next;
}

/** Picking "Une fois" makes the item a one-off; picking another periodicity makes a one-off recurring. */
export function withPeriodicity(v: ItemFormValues, periodicity: Periodicity): ItemFormValues {
  if (periodicity === 'one-off' && v.type !== 'one-off') return withType(v, 'one-off');
  if (periodicity !== 'one-off' && v.type === 'one-off')
    return { ...withType(v, 'recurring'), periodicity };
  return { ...v, periodicity };
}

const isInt = (text: string, min: number, max = Number.MAX_SAFE_INTEGER): boolean =>
  /^\d+$/.test(text.trim()) &&
  Number(text.trim()) >= min &&
  Number(text.trim()) <= max &&
  Number.isSafeInteger(Number(text.trim()));

export function validateForm(v: ItemFormValues): FormErrors {
  const errors: FormErrors = {};
  if (v.label.trim() === '') errors.label = 'error.label';
  if (v.category.trim() === '') errors.category = 'error.category';
  const amount = parseMoney(v.amountText);
  if (amount === undefined || amount <= 0) errors.amount = 'error.amount';
  if ((v.type === 'recurring' || v.type === 'savings') && v.dayOfMonth === undefined)
    errors.day = 'error.day';
  if (v.periodicity === 'every-n-months' && !isInt(v.everyNText, 1)) errors.everyN = 'error.everyN';
  if (v.type !== 'one-off' && v.end !== undefined && v.end < v.start)
    errors.end = 'error.endBeforeStart';
  if (
    v.type === 'one-off' &&
    v.spreadOn &&
    !isInt(v.installmentsText, MIN_INSTALLMENTS, MAX_INSTALLMENTS)
  )
    errors.installments = 'error.installments';
  if (v.shared && v.type !== 'savings') {
    if (v.person.trim() === '') errors.person = 'error.person';
    if (parsePercent(v.myShareText) === undefined) errors.share = 'error.share';
  }
  if (v.type === 'savings' && v.goalText.trim() !== '') {
    const goal = parseMoney(v.goalText);
    if (goal === undefined || goal <= 0) errors.goal = 'error.goal';
  }
  return errors;
}

/**
 * The amount history to store. A new or single-version item has one version, from its start. With several versions, a
 * changed amount adds a version effective from `amountFrom` (the first day of the viewed month, or today) instead of
 * rewriting the latest one, which may lie in the past; a latest version that is not yet in force is rewritten.
 */
export function effectiveVersions(v: ItemFormValues, amountFrom: Day): AmountVersion[] {
  const amount = parseMoney(v.amountText) ?? 0;
  const asc = sortAsc(v.versions);
  if (v.type === 'one-off' || asc.length <= 1) return [{ effectiveFrom: v.start, amount }];
  const latest = asc[asc.length - 1]!;
  if (latest.amount === amount) return asc;
  if (amountFrom <= latest.effectiveFrom)
    return asc.map((x, i) => (i === asc.length - 1 ? { ...x, amount } : x));
  return addVersion(asc, amountFrom, amount);
}

/**
 * Builds the stored item. The values must be valid (see `validateForm`). `original` is the item being edited: its
 * sharing window is kept (only the person and the rate change); a new sharing starts with the item.
 */
export function buildItem(
  v: ItemFormValues,
  id: string,
  options: { original?: StoredItem; amountFrom?: Day } = {},
): StoredItem {
  const versions = effectiveVersions(v, options.amountFrom ?? v.start);

  const item: StoredItem = {
    id,
    label: v.label.trim(),
    category: v.category.trim(),
    type: v.type,
    periodicity: v.periodicity,
    start: v.start,
    versions,
  };
  if (v.periodicity === 'every-n-months') item.n = Number(v.everyNText.trim());
  if (v.type === 'recurring' || v.type === 'savings') item.dayOfMonth = v.dayOfMonth;
  if (v.type !== 'one-off' && v.end !== undefined) item.end = v.end;
  if (v.type === 'one-off' && v.spreadOn)
    item.spread = { installments: Number(v.installmentsText.trim()) };
  if (v.shared && v.type !== 'savings') {
    const kept = options.original?.sharing;
    const window = kept
      ? { start: kept.start, ...(kept.end !== undefined ? { end: kept.end } : {}) }
      : {
          start: v.start,
          ...(v.type !== 'one-off' && v.end !== undefined ? { end: v.end } : {}),
        };
    item.sharing = {
      person: v.person.trim(),
      rateBp: 10000 - (parsePercent(v.myShareText) ?? 5000),
      ...window,
    };
  }
  if (v.type === 'savings' && v.goalText.trim() !== '') item.goal = parseMoney(v.goalText);
  if (v.type === 'savings') {
    if (!v.adjustable) item.fixedAmount = true;
    if (options.original?.adjustments) item.adjustments = options.original.adjustments;
  }
  return item;
}

/** Identifiers that would clash with a route ("/items/new", "/items/new/recurring", ...). */
const RESERVED_IDS = ['new', 'recurring', 'one-off', 'variable', 'savings'];

/** A new identifier from the label, unique among the items and the incomes, and never a reserved route word. */
export function newItemId(label: string, existing: string[], incomeIds: string[] = []): string {
  const base =
    label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item';
  const taken = (id: string) =>
    RESERVED_IDS.includes(id) || existing.includes(id) || incomeIds.includes(id);
  let id = base;
  for (let i = 2; taken(id); i++) id = `${base}-${i}`;
  return id;
}

// ---------- Changes to the budget data

export interface ActualChange {
  month: Month;
  /** Real amount in minor units, or undefined to go back to the planned amount. */
  amount: number | undefined;
}

/** Adds or replaces an item (and sets or clears its real amount for a month). Never mutates `data`. */
export function upsertItem(data: BudgetData, item: StoredItem, actual?: ActualChange): BudgetData {
  const exists = data.items.some((i) => i.id === item.id);
  const items = exists
    ? data.items.map((i) => (i.id === item.id ? item : i))
    : [...data.items, item];
  let actuals = data.actuals;
  if (actual) {
    actuals = actuals.filter((a) => !(a.itemId === item.id && a.month === actual.month));
    if (actual.amount !== undefined)
      actuals = [...actuals, { itemId: item.id, month: actual.month, amount: actual.amount }];
  }
  return { ...data, items, actuals };
}

/** Deletes an item and everything that points to it (real amounts, events, scenarios). Closed months keep their frozen lines. */
export function deleteItem(data: BudgetData, id: string): BudgetData {
  return {
    ...data,
    items: data.items.filter((i) => i.id !== id),
    actuals: data.actuals.filter((a) => a.itemId !== id),
    // An event that only pointed to this item has nothing left to do: it goes away with it.
    events: data.events.flatMap((e) => {
      const activates = e.activates.filter((x) => x !== id);
      const stops = e.stops.filter((x) => x !== id);
      const touched = activates.length !== e.activates.length || stops.length !== e.stops.length;
      return touched && activates.length === 0 && stops.length === 0
        ? []
        : [{ ...e, activates, stops }];
    }),
    // A scenario keeps its other changes; only the references to this item go.
    scenarios: data.scenarios.map((s) => {
      const remove = s.remove.filter((x) => x !== id);
      const changes = s.changes.filter((c) => c.itemId !== id);
      return remove.length === s.remove.length && changes.length === s.changes.length
        ? s
        : { ...s, remove, changes };
    }),
  };
}

/** Planned amount of an item in a budget period (what the engine expects before any real amount). */
export function plannedForMonth(data: BudgetData, itemId: string, month: Month): number {
  const p = data.budget.periodStartDay;
  const end = periodEnd(month, p);
  const planned = { ...data, actuals: data.actuals.filter((a) => a.month !== month) };
  return occurrencesIn(withAdjustedSavings(planned, end), periodStart(month, p), end)
    .filter((o) => o.itemId === itemId && (o.nature === 'expense' || o.nature === 'savings'))
    .reduce((sum, o) => sum + o.amount, 0);
}

export const actualFor = (data: BudgetData, itemId: string, month: Month): number | undefined =>
  data.actuals.find((a) => a.itemId === itemId && a.month === month)?.amount;

export const isMonthClosed = (data: BudgetData, month: Month): boolean =>
  data.closedMonths.some((m) => m.month === month);

/** What was really spent on an item in the budget period before the one containing `today`: the closed month's line or an entered real amount. */
export function lastMonthReal(data: BudgetData, itemId: string, today: Day): number | undefined {
  const month = addMonths(periodOf(today, data.budget.periodStartDay), -1);
  const closed = data.closedMonths.find((m) => m.month === month);
  if (closed) return closed.lines.find((l) => l.id === itemId)?.amount;
  return actualFor(data, itemId, month);
}

/** Projected balance on a day without this item (for the note under a one-off date); undefined without any checkpoint. */
export function balanceOnDay(
  data: BudgetData,
  itemId: string | undefined,
  day: Day,
): number | undefined {
  if (data.checkpoints.length === 0) return undefined;
  const without = itemId === undefined ? data : deleteItem(data, itemId);
  return balanceAt(without, day);
}

// ---------- Savings goal

export interface SavingsPlan {
  /** Number of deposits needed to reach the goal. */
  deposits: number;
  /** Months from the first deposit to the goal, inclusive of the period between deposits. */
  months: number;
  /** Month of the last deposit: the goal is reached then. */
  reachedIn: Month;
  /** Amount put aside up to `today`. */
  saved: number;
}

const STEP: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12 };
/** How far ahead the deposits are looked for (the engine's own occurrences, so versions and end date count). */
const PLAN_HORIZON_MONTHS = 600;

export function savingsPlan(
  data: BudgetData,
  item: StoredItem,
  goal: number,
  today: Day,
): SavingsPlan | undefined {
  const amount = latestAmount(item.versions);
  if (!amount || amount <= 0 || goal <= 0 || item.dayOfMonth === undefined) return undefined;
  const step =
    item.periodicity === 'every-n-months' ? (item.n ?? 1) : (STEP[item.periodicity] ?? 1);
  if (!Number.isInteger(step) || step < 1) return undefined;
  const alone: BudgetData = {
    ...data,
    items: [item],
    incomes: [],
    events: [],
    actuals: [],
  };
  const deposits = occurrencesBetween(
    alone,
    item.start,
    endOfMonth(addMonths(monthOf(item.start), PLAN_HORIZON_MONTHS)),
  ).filter((o) => o.itemId === item.id && o.nature === 'savings');
  let total = 0;
  let count = 0;
  let reached: Month | undefined;
  let saved = 0;
  for (const o of deposits) {
    total += o.amount;
    count++;
    if (o.date !== undefined && o.date <= today) saved += o.amount;
    if (total >= goal) {
      reached = o.date === undefined ? o.month : periodOf(o.date, data.budget.periodStartDay);
      break;
    }
  }
  if (reached === undefined) return undefined;
  return {
    deposits: count,
    months: count * step,
    reachedIn: reached,
    saved: Math.min(saved, goal),
  };
}

// ---------- Engine validation of the result

/** Message key (under "error.") for an engine issue we can explain, or undefined. */
export function issueMessageKey(issue: string): string | undefined {
  if (/end before start/.test(issue)) return 'error.endBeforeStart';
  if (/\.dayOfMonth/.test(issue)) return 'error.day';
  if (/\.n:/.test(issue)) return 'error.everyN';
  if (/spread\.installments/.test(issue)) return 'error.installments';
  if (/sharing/.test(issue)) return 'error.share';
  if (/versions/.test(issue)) return 'error.amount';
  if (/\.label/.test(issue)) return 'error.label';
  return undefined;
}

/** Engine validation of the data about to be saved: the list of the explainable problems (empty when valid). */
export function checkData(data: BudgetData): { valid: boolean; keys: string[] } {
  const issues = validateBudgetData(data);
  if (issues.length === 0) return { valid: true, keys: [] };
  const keys = [...new Set(issues.map((i) => issueMessageKey(i) ?? 'error.engineGeneric'))];
  return { valid: false, keys };
}
