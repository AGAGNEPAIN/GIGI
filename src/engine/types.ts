import type { Currency } from './money';
import type { Day, Month } from './dates';

/** Amounts are minor units (safe integers). Dates are ISO strings (see dates.ts). */
/** `variable`: a budget of day-to-day spending. Kept in the data of older budgets, counted nowhere. */
export type ItemType = 'recurring' | 'one-off' | 'variable' | 'savings';
export type Periodicity = 'monthly' | 'quarterly' | 'yearly' | 'every-n-months' | 'one-off';

export interface AmountVersion {
  effectiveFrom: Day;
  amount: number;
}

export interface Sharing {
  person: string;
  /** The other person's share, in basis points (5000 = 50 %). */
  rateBp: number;
  start: Day;
  end?: Day;
}

export interface Schedule {
  periodicity: Periodicity;
  /** For 'every-n-months'. */
  n?: number;
  /** Day of the month; absent for a variable item. */
  dayOfMonth?: number;
  start: Day;
  end?: Day;
  versions: AmountVersion[];
}

export interface Item extends Schedule {
  id: string;
  label: string;
  category: string;
  type: ItemType;
  sharing?: Sharing;
  /** The total (first version) is split over n monthly installments. */
  spread?: { installments: number };
  /** Savings target, in minor units (only for a savings item). */
  goal?: number;
  /**
   * Savings only, and no longer used: older versions lowered the savings of a tight month unless this was `true`. A
   * savings item now always counts in full.
   */
  fixedAmount?: boolean;
  /** Savings only: amounts assumed on past dates instead of the default one, recorded by older versions. */
  adjustments?: SavingsAdjustment[];
}

export interface SavingsAdjustment {
  date: Day;
  /** Minor units, >= 0. */
  amount: number;
}

export interface Income extends Schedule {
  id: string;
  label: string;
  type: 'base' | 'bonus' | 'one-off';
}

export interface Checkpoint {
  id: string;
  date: Day;
  amount: number;
  /** No longer used: spending that older versions left out of their estimate. */
  exceptional?: number;
  /** Operations planned on or before `date` that the bank had not counted yet: they apply the day after this balance. */
  pending?: PendingOperation[];
}

/** One planned operation: an item or an income, and its planned date. */
export interface PendingOperation {
  itemId: string;
  date: Day;
}

export interface Budget {
  currency: Currency;
  startMonth: Month;
  periodStartDay: number;
  minBalance: number;
  overdraft: number;
  /** No longer used, like `untrackedMonthly`: older versions estimated the day-to-day spending. Kept for their backups. */
  provisionEnabled: boolean;
  untrackedMonthly?: number;
}

export interface BudgetEvent {
  id: string;
  name: string;
  date: Day;
  end?: Day;
  activates: string[];
  stops: string[];
  /** false = switched off (kept in the list, ignored by projections); absent or true = active. */
  enabled?: boolean;
}

export interface ActualOverride {
  itemId: string;
  month: Month;
  amount: number;
}

export interface MonthSummary {
  month: Month;
  opening: number;
  income: number;
  fixedCharges: number;
  /** Always 0 now; older closed months count their variable items here. */
  variableSpending: number;
  savings: number;
  /** Day-to-day spending: what the balances show and no item explains. */
  untracked: number;
  closingBalance: number;
  leftToLive: number;
}

export interface MonthLine {
  id: string;
  label: string;
  block: 'fixed' | 'variable' | 'income';
  amount: number;
}

export interface ClosedMonth {
  month: Month;
  planned: MonthSummary;
  actual: MonthSummary;
  lines: MonthLine[];
  /** Written by older versions only: days that carried their estimate of the day-to-day spending. */
  closedDays?: number;
  /** Written by older versions only: the envelope of the month and what was spent in it. */
  living?: { budget: number; spent: number };
}

/** Written by older versions only: a saved variant of the budget, with items removed and items changed. */
export interface Scenario {
  id: string;
  name: string;
  remove: string[];
  changes: {
    itemId: string;
    amount?: number;
    effectiveFrom?: string;
    dayOfMonth?: number;
    start?: string;
    end?: string;
  }[];
}

export interface BudgetData {
  budget: Budget;
  items: Item[];
  incomes: Income[];
  checkpoints: Checkpoint[];
  closedMonths: ClosedMonth[];
  /** Older versions only, emptied when the data is read (`withoutEvents`); kept so that the format stays the same. */
  events: BudgetEvent[];
  actuals: ActualOverride[];
  /** Older versions only, like `events`. */
  scenarios: Scenario[];
}

export type Nature = 'expense' | 'savings' | 'income' | 'reimbursement';

export interface Occurrence {
  itemId: string;
  /** Calendar month of the date. */
  month: Month;
  date: Day;
  /** The planned date, when the operation was still missing from a balance and `date` was moved after it. */
  due?: Day;
  /** Positive amount; the direction comes from `nature`. */
  amount: number;
  nature: Nature;
}
