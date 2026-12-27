import {
  addDays,
  addMonths,
  diffDays,
  projectionRate,
  untrackedBetween,
  flowBetween,
  latestCheckpoint,
  lowPoint,
  occurrencesBetween,
  periodEnd,
  periodOf,
  project,
  withAdjustedSavings,
  type BudgetData,
  type CurvePoint,
  type Day,
  type Month,
} from '../../../engine';
import { horizonStart } from './horizon';
import { nextIncomeAfter, type IncomeInfo } from './income';

/** One line of "Pourquoi ce mois est à risque". The lines add up to the lowest balance of the month. */
export type ReasonRow =
  | { kind: 'balance'; date: Day; amount: number }
  /** Direct debits and savings between the last balance and the low point (negative). */
  | { kind: 'charges'; amount: number }
  | { kind: 'untracked'; days: number; amount: number }
  /** Income and reimbursements received before the low point (positive). Named when it is a single income. */
  | { kind: 'income'; label?: string; date?: Day; amount: number }
  /** A closed month re-bases the curve on its frozen balance: the difference is shown, never hidden. */
  | { kind: 'closed'; amount: number };

export interface RiskyMonthModel {
  month: Month;
  atRisk: boolean;
  low: CurvePoint;
  /** The days of the month still ahead, for the small chart. */
  points: CurvePoint[];
  lowIndex: number;
  rows: ReasonRow[];
  /** The first income after the low point ("juste avant le salaire du 28 nov."). */
  nextIncome?: IncomeInfo;
  /** Days between the low point and that income. */
  incomeGapDays?: number;
  /** Untracked spending already counted (minor units per day, rounded as the engine does). */
  untrackedPerDay: number;
  provision: 'active' | 'disabled' | 'missing';
}

const MAX_MONTHS_AHEAD = 36;

/** The detail of a month; undefined when it is over, or beyond the 36 months the curve covers. */
export function riskyMonthModel(
  d: BudgetData,
  today: Day,
  month: Month,
): RiskyMonthModel | undefined {
  const anchor = latestCheckpoint(d);
  const start = horizonStart(d, today);
  if (!anchor || start === undefined) return undefined;
  const p = d.budget.periodStartDay;
  const first = periodOf(start, p);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return undefined;
  if (month < first || month > addMonths(first, MAX_MONTHS_AHEAD - 1)) return undefined;
  const points = project(d, periodEnd(month, p)).filter(
    (x) => periodOf(x.date, p) === month && x.date >= start,
  );
  if (points.length === 0) return undefined;
  const low = lowPoint(points);

  const rate = projectionRate(d, low.date);
  const flow = flowBetween(withAdjustedSavings(d, low.date), anchor.date, low.date);
  const days = diffDays(anchor.date, low.date);
  const untracked = untrackedBetween(d, anchor.date, low.date);
  const incomeOccurrences = occurrencesBetween(d, addDays(anchor.date, 1), low.date).filter(
    (o) => o.nature === 'income' || o.nature === 'reimbursement',
  );

  const rows: ReasonRow[] = [{ kind: 'balance', date: anchor.date, amount: anchor.amount }];
  const charges = flow.expenses + flow.savings;
  if (charges !== 0) rows.push({ kind: 'charges', amount: -charges });
  if (untracked !== 0) rows.push({ kind: 'untracked', days, amount: -untracked });
  if (flow.income !== 0) {
    const only = incomeOccurrences.length === 1 ? incomeOccurrences[0]! : undefined;
    rows.push(
      only && only.nature === 'income' && only.date
        ? {
            kind: 'income',
            label: d.incomes.find((i) => i.id === only.itemId)?.label ?? only.itemId,
            date: only.date,
            amount: flow.income,
          }
        : { kind: 'income', amount: flow.income },
    );
  }
  const closed = low.balance - (anchor.amount + flow.net - untracked);
  if (closed !== 0) rows.push({ kind: 'closed', amount: closed });

  const nextIncome = nextIncomeAfter(d, low.date);
  return {
    month,
    atRisk: low.balance < d.budget.minBalance,
    low,
    points,
    lowIndex: points.findIndex((p) => p.date === low.date),
    rows,
    nextIncome,
    incomeGapDays: nextIncome ? diffDays(low.date, nextIncome.date) : undefined,
    untrackedPerDay: Math.round(rate.rate),
    provision: rate.active ? 'active' : rate.reason === 'disabled' ? 'disabled' : 'missing',
  };
}

/** Sum of the lines: equals the low point of the month (the screen shows it as the total). */
export function rowsTotal(rows: ReasonRow[]): number {
  return rows.reduce((sum, r) => sum + r.amount, 0);
}
