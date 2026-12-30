import {
  MAX_ADVICE_INSTALLMENTS,
  maxAffordableAmount,
  Money,
  purchaseAdvice,
  simulate,
  simulationEnd,
  type BudgetData,
  type Day,
  type Month,
  type Purchase,
  type Simulation,
  type Verdict,
} from '../../../engine';
import { incomeOn, type IncomeInfo } from './income';
import { perDay } from './living-model';
import { wholeUnits } from './money-text';
import { withQuery } from './query';

export type SimMode = Purchase['mode'];

export const INSTALLMENT_CHOICES = [2, 3, 4, 6] as const;
export const MIN_INSTALLMENTS = 2;
export const DEFAULT_INSTALLMENTS = 3;

/** What the user entered. `amount` is undefined while the field is empty or not an amount. */
export interface SimulateInput {
  amount?: number;
  date: Day;
  mode: SimMode;
  installments?: number;
}

/** A positive whole number of minor units from a query parameter, else undefined. */
export function parseQueryAmount(raw: string | undefined): number | undefined {
  if (raw === undefined || !/^\d+$/.test(raw)) return undefined;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

/** A real calendar day ("2026-02-30" is refused) from a query parameter, else undefined. */
export function parseQueryDay(raw: string | undefined): Day | undefined {
  if (raw === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const [y, m, d] = raw.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
    ? raw
    : undefined;
}

export function parseQueryMode(raw: string | undefined): SimMode {
  return raw === 'recurring' || raw === 'spread' ? raw : 'once';
}

export function parseQueryInstallments(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= MIN_INSTALLMENTS && n <= MAX_ADVICE_INSTALLMENTS
    ? n
    : DEFAULT_INSTALLMENTS;
}

/** The installment choices to show: the usual ones, plus the current count when it is another one (e.g. 5 or 9). */
export function installmentChoices(current: number): number[] {
  const usual: number[] = [...INSTALLMENT_CHOICES];
  return usual.includes(current) ? usual : [...usual, current].sort((a, b) => a - b);
}

/** The parts of a purchase split in `count` equal monthly installments (the cents go to the first ones). */
export function installmentPlan(
  amount: number,
  count: number,
): { parts: number[]; first: number; last: number; equal: boolean } {
  const parts = Money.fromMinorUnits(amount)
    .allocate(Array<number>(count).fill(1))
    .map((m) => m.minorUnits);
  return { parts, first: parts[0]!, last: parts.at(-1)!, equal: parts[0] === parts.at(-1) };
}

/** What is left to live on, without and with the purchase (whole currency units, rounded down). */
export interface ChangeView {
  before: number;
  after: number;
  /** What the purchase costs over that time (not rounded), and in how many payments. */
  cost: number;
  payments: number;
}

export interface SimulateView {
  verdict: Verdict;
  /** The next pay; absent when no income is planned. */
  nextIncome?: IncomeInfo;
  /** That income is late: nobody knows its day. */
  late: boolean;
  /** Until the next pay; absent when nothing is paid by then. */
  current?: ChangeView & { perDayBefore: number; perDayAfter: number };
  /** The months after it in which something is paid: how many, the first one, and one of them like the others. */
  later?: ChangeView & { count: number; first: Month };
  /** Money missing (rounded up), when the verdict is "no". */
  missing?: {
    amount: number;
    /** Before the next pay, in every month concerned, or in the worst one only. */
    when: { kind: 'current' } | { kind: 'every' } | { kind: 'month'; month: Month };
    /** The authorised overdraft would cover it. */
    covered: boolean;
  };
  effectiveDate: Day;
  /** The purchase was dated on or before the last balance, so it is counted on `effectiveDate` instead. */
  moved: boolean;
}

export type SimulateOutcome =
  | { kind: 'empty' }
  /** The purchase is after the months looked at: no verdict can be given. */
  | { kind: 'out-of-range'; lastDay: Day }
  | { kind: 'ready'; view: SimulateView };

const purchaseOf = (input: SimulateInput, amount: number): Purchase => ({
  amount,
  date: input.date,
  mode: input.mode,
  installments: input.mode === 'spread' ? (input.installments ?? DEFAULT_INSTALLMENTS) : undefined,
});

function missingOf(d: BudgetData, sim: Simulation): SimulateView['missing'] {
  const { exponent } = d.budget.currency;
  const of = (after: number, when: NonNullable<SimulateView['missing']>['when']) => ({
    amount: 0 - wholeUnits(after, exponent),
    when,
    covered: 0 - after <= d.budget.overdraft,
  });
  if (sim.current && sim.current.after < 0) return of(sim.current.after, { kind: 'current' });
  const short = sim.months.filter((m) => m.after < 0);
  if (short.length === 0) return undefined;
  const worst = short.reduce((low, m) => (m.after < low.after ? m : low));
  if (short.length === 1 || short.length < sim.months.length)
    return of(worst.after, { kind: 'month', month: worst.month });
  // Missing every month: the figure of an ordinary month, not of the worst one.
  return of(middle(short).after, { kind: 'every' });
}

const middle = <T extends { before: number }>(months: T[]): T =>
  [...months].sort((a, b) => a.before - b.before)[Math.floor((months.length - 1) / 2)]!;

/** The verdict and its figures for the form, or why there are none. */
export function simulateOutcome(d: BudgetData, input: SimulateInput, today: Day): SimulateOutcome {
  const lastDay = simulationEnd(d, today);
  if (input.amount === undefined || input.amount <= 0 || lastDay === undefined)
    return { kind: 'empty' };
  const sim = simulate(d, purchaseOf(input, input.amount), today);
  if (!sim) return { kind: 'out-of-range', lastDay };
  const { exponent } = d.budget.currency;
  const whole = (c: ChangeView): ChangeView => ({
    before: wholeUnits(c.before, exponent),
    after: wholeUnits(c.after, exponent),
    cost: c.cost,
    payments: c.payments,
  });
  const { now, current, months } = sim;
  return {
    kind: 'ready',
    view: {
      verdict: sim.verdict,
      late: now.late,
      nextIncome: now.nextIncome ? incomeOn(d, now.nextIncome, now.today) : undefined,
      current: current && {
        ...whole(current),
        perDayBefore: perDay(current.before, now.days, exponent),
        perDayAfter: perDay(current.after, now.days, exponent),
      },
      later:
        months.length > 0
          ? { ...whole(middle(months)), count: months.length, first: months[0]!.month }
          : undefined,
      missing: missingOf(d, sim),
      effectiveDate: sim.effectiveDate,
      moved: sim.effectiveDate !== input.date,
    },
  };
}

/**
 * The link to the "new item" screen carrying the simulated purchase. The purchase itself is never saved;
 * the item form receives it as a starting point.
 */
export function itemLink(input: SimulateInput): string {
  return withQuery('/items/new', {
    amount: input.amount,
    date: input.date,
    mode: input.mode,
    installments:
      input.mode === 'spread' ? (input.installments ?? DEFAULT_INSTALLMENTS) : undefined,
  });
}

/** The link back to the simulation form (or the spread screen) with the same purchase. */
export function simulateLink(input: SimulateInput, path = '/simulate'): string {
  return withQuery(path, {
    amount: input.amount,
    date: input.date,
    mode: path === '/simulate' && input.mode !== 'once' ? input.mode : undefined,
    installments: path === '/simulate/spread' ? input.installments : undefined,
  });
}

/** A way to make the purchase pass, with the link that opens the screen on that alternative. */
export interface Suggestion {
  kind: 'spread' | 'later';
  /** `spread`: the number of monthly installments and the first one's amount. */
  installments?: number;
  installmentAmount?: number;
  /** The installments are not all equal (the cents do not divide evenly). */
  approximate?: boolean;
  /** `later`: the first day the purchase passes, and the pay received that day, if any. */
  date?: Day;
  pay?: IncomeInfo;
  link: string;
}

/**
 * "Pour que ça passe": alternatives from the engine when the verdict is "no". `path` is the screen showing the
 * suggestions, so that a later date stays on it.
 */
export function simulateSuggestions(
  d: BudgetData,
  input: SimulateInput,
  today: Day,
  path: '/simulate' | '/simulate/spread' = '/simulate',
): Suggestion[] {
  const { amount } = input;
  if (amount === undefined || amount <= 0) return [];
  return purchaseAdvice(d, purchaseOf(input, amount), today).map((a): Suggestion => {
    if (a.kind === 'spread') {
      const plan = installmentPlan(amount, a.installments!);
      return {
        kind: 'spread',
        installments: a.installments,
        installmentAmount: plan.first,
        approximate: !plan.equal,
        link: simulateLink(
          { amount, date: input.date, mode: 'once', installments: a.installments },
          '/simulate/spread',
        ),
      };
    }
    return {
      kind: 'later',
      date: a.date,
      pay: incomeOn(d, a.date!),
      link: simulateLink({ ...input, date: a.date! }, path),
    };
  });
}

/** The amounts offered as quick entries on the empty form, in whole currency units. */
export const QUICK_AMOUNTS = [20, 50, 100, 250, 500, 1000] as const;

/** The largest one-off purchase that gives "yes" on `date`, in minor units; undefined when none does. */
export function affordableUpTo(d: BudgetData, date: Day, today: Day): number | undefined {
  return maxAffordableAmount(d, date, today);
}
