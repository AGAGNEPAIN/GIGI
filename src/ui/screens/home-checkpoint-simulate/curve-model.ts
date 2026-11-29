import {
  latestCheckpoint,
  lowPoint,
  riskyMonths,
  type BudgetData,
  type Checkpoint,
  type CurvePoint,
  type Day,
  type Month,
} from '../../../engine';
import { horizonCurve } from './horizon';

export const PERIODS = [12, 24, 36] as const;
export type Period = (typeof PERIODS)[number];

export interface RiskRow {
  month: Month;
  lowPoint: CurvePoint;
  /** "zero": below zero; "threshold": between zero and the safety minimum. */
  kind: 'zero' | 'threshold';
}

export interface CurveModel {
  months: Period;
  points: CurvePoint[];
  lastBalance: Checkpoint;
  risky: RiskRow[];
  /** Cursor position when the screen opens: the lowest point, the number people come to read. */
  initialCursor: number;
}

/** Reads a period from the query ("24"), falling back to 12 months for anything else. */
export function parsePeriod(raw: string | undefined): Period {
  const n = Number(raw);
  return (PERIODS as readonly number[]).includes(n) ? (n as Period) : 12;
}

export function curveModel(d: BudgetData, today: Day, months: Period): CurveModel | undefined {
  const lastBalance = latestCheckpoint(d);
  const points = horizonCurve(d, today, months);
  if (!lastBalance || points.length === 0) return undefined;
  const risky = riskyMonths(points, d.budget.minBalance, d.budget.periodStartDay).map(
    (r): RiskRow => ({
      month: r.month,
      lowPoint: r.lowPoint,
      kind: r.lowPoint.balance < 0 ? 'zero' : 'threshold',
    }),
  );
  const low = lowPoint(points);
  return {
    months,
    points,
    lastBalance,
    risky,
    initialCursor: points.findIndex((p) => p.date === low.date),
  };
}

/** Keeps a cursor position inside the curve (a slider can briefly hold a stale value when the period changes). */
export function clampCursor(index: number, length: number): number {
  if (length <= 0) return 0;
  return Math.min(length - 1, Math.max(0, Math.round(Number.isFinite(index) ? index : 0)));
}

/** What the cursor reads: the day, the balance, and whether the balance is below zero. */
export function readCursor(
  points: CurvePoint[],
  index: number,
): CurvePoint & { belowZero: boolean } {
  const p = points[clampCursor(index, points.length)]!;
  return { date: p.date, balance: p.balance, belowZero: p.balance < 0 };
}

/**
 * The cursor is remembered as a day, so it stays on that day when the period changes; when the day is no longer
 * on the curve (a shorter period) it falls back to `fallback`.
 */
export function cursorIndex(points: CurvePoint[], day: Day | undefined, fallback: number): number {
  if (day !== undefined) {
    const found = points.findIndex((p) => p.date === day);
    if (found >= 0) return found;
  }
  return clampCursor(fallback, points.length);
}
