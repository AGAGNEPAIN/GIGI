import {
  addDays,
  addMonths,
  clampedDay,
  projectionRate,
  purchaseAdvice,
  maxAffordableAmount,
  dayOfMonthOf,
  Money,
  MAX_ADVICE_INSTALLMENTS,
  monthOf,
  type BudgetData,
  type CurvePoint,
  type Day,
  type Purchase,
  type Simulation,
  type Verdict,
} from '../../../engine';
import {
  effectivePurchaseDate,
  simulateFromPurchase,
  simulationEnd,
} from '../../../engine/simulation-from';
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

export interface SimulateView {
  verdict: Verdict;
  low: CurvePoint;
  lowWithout: CurvePoint;
  /** Both curves over the zoom window (from the purchase to a few days after the low point). */
  withPurchase: CurvePoint[];
  withoutPurchase: CurvePoint[];
  /** Index of the low point inside the window. */
  lowIndex: number;
  suggestedDate?: Day;
  /** Adjustable savings given up over the forecast to make room for the purchase (minor units). */
  savingsCut: number;
  effectiveDate: Day;
  /** The purchase was dated on or before the last balance, so it is counted on `effectiveDate` instead. */
  moved: boolean;
  /** Last day the simulation looks at (the curve is shorter than 12 months when the balance is not recent). */
  horizonEnd: Day;
  /** Untracked spending counted by the calculation, minor units per day. */
  dailyRate: number;
  provisionSource: 'chosen' | 'measured' | 'none';
  provision: 'active' | 'disabled' | 'missing';
}

/** Zoom: from the purchase date to a week after the low point, at least 14 days. */
function windowEnd(effective: Day, low: Day, lastPurchase: Day, last: Day): Day {
  const wanted = [addDays(low, 8), addDays(effective, 14), addDays(lastPurchase, 14)]
    .sort()
    .at(-1)!;
  return wanted > last ? last : wanted;
}

/** Day of the last installment (or the purchase day for a single payment). */
function lastPaymentDay(input: SimulateInput, effective: Day): Day {
  if (input.mode !== 'spread') return effective;
  const months = (input.installments ?? 1) - 1;
  return clampedDay(addMonths(monthOf(effective), months), dayOfMonthOf(effective));
}

export type SimulateOutcome =
  | { kind: 'empty' }
  /** The purchase (or its last installment) is after the last day of the forecast: no verdict can be given. */
  | { kind: 'out-of-range'; effectiveDate: Day; lastDay: Day }
  | { kind: 'ready'; view: SimulateView };

/** The verdict and curves for the form, or why there are none. */
export function simulateOutcome(d: BudgetData, input: SimulateInput): SimulateOutcome {
  if (input.amount === undefined || input.amount <= 0 || d.checkpoints.length === 0)
    return { kind: 'empty' };
  const purchase: Purchase = {
    amount: input.amount,
    date: input.date,
    mode: input.mode,
    installments:
      input.mode === 'spread' ? (input.installments ?? DEFAULT_INSTALLMENTS) : undefined,
  };
  const effective = effectivePurchaseDate(d, input.date)!;
  const last = simulationEnd(d)!;
  if (effective > last || lastPaymentDay(input, effective) > last)
    return { kind: 'out-of-range', effectiveDate: effective, lastDay: last };
  let sim: Simulation;
  try {
    sim = simulateFromPurchase(d, purchase);
  } catch {
    return { kind: 'empty' };
  }
  const rate = projectionRate(d, sim.effectiveDate);
  const start = sim.effectiveDate;
  const end = windowEnd(start, sim.lowPoint.date, lastPaymentDay(input, start), last);
  const inWindow = (p: CurvePoint) => p.date >= start && p.date <= end;
  const withPurchase = sim.curveWith.filter(inWindow);
  const withoutPurchase = sim.curveWithout.filter(inWindow);
  const lowIndex = Math.max(
    0,
    withPurchase.findIndex((p) => p.date === sim.lowPoint.date),
  );
  return {
    kind: 'ready',
    view: {
      verdict: sim.verdict,
      low: sim.lowPoint,
      lowWithout: sim.lowPointWithout,
      withPurchase,
      withoutPurchase,
      lowIndex,
      suggestedDate: sim.suggestedDate,
      savingsCut: sim.savingsCut,
      effectiveDate: sim.effectiveDate,
      moved: sim.effectiveDate !== input.date,
      horizonEnd: last,
      dailyRate: sim.dailyRate,
      provisionSource: rate.source,
      provision: rate.active ? 'active' : rate.reason === 'disabled' ? 'disabled' : 'missing',
    },
  };
}

/** The verdict and curves for the form; undefined without an amount, without a balance, or out of the forecast. */
export function simulateView(d: BudgetData, input: SimulateInput): SimulateView | undefined {
  const outcome = simulateOutcome(d, input);
  return outcome.kind === 'ready' ? outcome.view : undefined;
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
  verdict: Verdict;
  /** `spread`: the number of monthly installments and the first one's amount. */
  installments?: number;
  installmentAmount?: number;
  /** The installments are not all equal (the cents do not divide evenly). */
  approximate?: boolean;
  /** `later`: the first day the purchase gives "yes". */
  date?: Day;
  link: string;
}

/**
 * "Pour que ça passe": alternatives from the engine when the verdict is "no" or "tight" (nothing for "yes", an empty
 * form or an out-of-range purchase). `path` is the screen showing the suggestions, so that a later date stays on it.
 */
export function simulateSuggestions(
  d: BudgetData,
  input: SimulateInput,
  path: '/simulate' | '/simulate/spread' = '/simulate',
): Suggestion[] {
  const outcome = simulateOutcome(d, input);
  if (outcome.kind !== 'ready' || outcome.view.verdict === 'yes' || input.amount === undefined)
    return [];
  const purchase: Purchase = {
    amount: input.amount,
    date: input.date,
    mode: input.mode,
    installments:
      input.mode === 'spread' ? (input.installments ?? DEFAULT_INSTALLMENTS) : undefined,
  };
  return purchaseAdvice(d, purchase).map((a): Suggestion => {
    if (a.kind === 'spread') {
      const plan = installmentPlan(input.amount!, a.installments!);
      return {
        kind: 'spread',
        verdict: a.verdict,
        installments: a.installments,
        installmentAmount: plan.first,
        approximate: !plan.equal,
        link: simulateLink(
          { amount: input.amount, date: input.date, mode: 'once', installments: a.installments },
          '/simulate/spread',
        ),
      };
    }
    return {
      kind: 'later',
      verdict: a.verdict,
      date: a.date,
      link: simulateLink({ ...input, date: a.date! }, path),
    };
  });
}

/** The amounts offered as quick entries on the empty form, in whole currency units. */
export const QUICK_AMOUNTS = [20, 50, 100, 250, 500, 1000] as const;

/** The largest one-off purchase that gives "yes" on `date`, in minor units; undefined when none does. */
export function affordableUpTo(d: BudgetData, date: Day): number | undefined {
  return maxAffordableAmount(d, date);
}
