import type { Currency } from './money';
import type { Day, Month } from './dates';

/** Amounts are minor units (safe integers). Dates are ISO strings (see dates.ts). */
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
   * Savings only. By default the amount of a savings item is adjustable: the projection lowers it (never raises it)
   * when the balance would otherwise fall too low. `true` = always the full amount.
   */
  fixedAmount?: boolean;
  /** Savings only: amounts really assumed on given dates instead of the default one (kept when a balance is entered). */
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
  /** Exceptional spending (minor units, > 0) that happened in the interval ending at this balance; excluded from the measured rate. */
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
  provisionEnabled: boolean;
  /** Chosen monthly amount (minor units, >= 0) for untracked day-to-day spending; absent = use the measured rate. */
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
  variableSpending: number;
  savings: number;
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
  /** Days that carried the untracked-spending estimate when the month was closed. */
  closedDays?: number;
  /**
   * The living envelope (`Budget.untrackedMonthly`) of the period and what was spent in it, frozen when the month was
   * closed (minor units, both >= 0). Absent when no envelope was chosen, and in months closed before this existed.
   */
  living?: { budget: number; spent: number };
}

/** A saved variant of the budget: items removed and items changed. */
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
  events: BudgetEvent[];
  actuals: ActualOverride[];
  scenarios: Scenario[];
}

export type Nature = 'expense' | 'savings' | 'income' | 'reimbursement';

export interface Occurrence {
  itemId: string;
  /** Calendar month of the date; for a variable item, the budget period. */
  month: Month;
  /** Absent for a variable item (spread over the days of the budget period). */
  date?: Day;
  /** The planned date, when the operation was still missing from a balance and `date` was moved after it. */
  due?: Day;
  /** Positive amount; the direction comes from `nature`. */
  amount: number;
  nature: Nature;
  /** Variable items only, when the item is active for part of the period: its full envelope and active days (1-based from the start of the period, inclusive). */
  envelope?: number;
  fromDay?: number;
  toDay?: number;
}
