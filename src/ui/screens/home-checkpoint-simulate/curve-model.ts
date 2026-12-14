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
  /** The vertical range of the chart (the zero line and zone only when the curve is near or under zero). */
  domain: ChartDomain;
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
    domain: chartDomain(
      points.map((p) => p.balance),
      d.budget.minBalance,
    ),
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

/**
 * The point nearest to a horizontal position on the drawing: `px` is the distance from the left edge of the drawing,
 * `width` its width (the first point is at 0, the last at `width`). Out-of-range positions give the first or last point.
 */
export function indexAtPixel(px: number, width: number, count: number): number {
  if (count <= 1 || !(width > 0) || !Number.isFinite(px)) return 0;
  return clampCursor((px / width) * (count - 1), count);
}

/** The cursor moved by `delta` points (arrow keys), kept on the curve. */
export function stepCursor(index: number, delta: number, count: number): number {
  return clampCursor(index + delta, count);
}

/** The vertical range of the curve chart, in minor units. */
export interface ChartDomain {
  min: number;
  max: number;
  /** The zero line (and, under it, the "below zero" zone) belongs to the drawing: the curve is below zero or close to it. */
  zero: boolean;
  /** The safety minimum is inside the range (shown as a line when the zero line is not). */
  safety: boolean;
}

/**
 * The range a curve is drawn in. It fits the data with a little room, so the curve uses the height of the chart.
 * - Zero (and the zone under it) is part of the range only when the lowest value is below the margin above zero:
 *   the larger of the safety minimum and a fifth of the curve's own spread.
 * - The safety minimum is part of the range when it is not further under the lowest value than 3/4 of the spread or
 *   a quarter of that value (a minimum far below the curve would only squash it), or when the curve is under it.
 * Every value, so the low point too, is inside `[min, max]`; `zero` holds exactly when `min <= 0` (`max` is above 0).
 */
export function chartDomain(values: number[], minBalance: number): ChartDomain {
  const all = values.filter(Number.isFinite);
  if (all.length === 0) return { min: -1, max: 1, zero: true, safety: false };
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const spread = hi - lo;
  const floorMin = Math.max(0, Number.isFinite(minBalance) ? minBalance : 0);
  const zero = lo <= Math.max(floorMin, spread / 5);
  let min = lo;
  let max = hi;
  if (zero) {
    min = Math.min(min, 0);
    max = Math.max(max, 0);
  }
  const safety = floorMin > 0 && (zero || floorMin >= lo - Math.max(spread * 0.75, lo * 0.25));
  if (safety) {
    min = Math.min(min, floorMin);
    max = Math.max(max, floorMin);
  }
  const pad = Math.max((max - min) * 0.08, 1);
  max += pad;
  min -= pad;
  // Room under the lowest point can reach zero (a small minimum next to a large spread): the zero line is then drawn.
  return { min, max, zero: min <= 0, safety };
}
