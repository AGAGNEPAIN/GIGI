import {
  projectionRate,
  latestCheckpoint,
  type BudgetData,
  type CurvePoint,
  type Day,
  type Upcoming,
} from '../../../engine';
import { todayViewOrHorizon } from './horizon';
import { incomeOn, type IncomeInfo } from './income';
import { staleDays } from './text';

/**
 * Splits the ceiling (rounded down to whole units, never overstated) into the untracked rate (rounded to the nearest
 * whole unit) and the margin (the rest), so that the two parts shown add up exactly to the figure shown.
 */
export function ceilingParts(
  roomPerDay: number,
  untrackedPerDay: number,
  exponent = 2,
): { ceiling: number; rate: number; room: number } {
  const unit = 10 ** exponent;
  const ceiling = Math.floor((roomPerDay + untrackedPerDay) / unit) * unit;
  const rate = Math.min(Math.round(untrackedPerDay / unit) * unit, ceiling);
  return { ceiling, rate, room: ceiling - rate };
}

export interface TodayModel {
  /**
   * The one figure shown large: the most that can be spent per day (untracked spending included) until the next
   * income without going under the safety minimum = `roomPerDay` + the untracked rate already counted.
   */
  ceilingPerDay: number;
  /**
   * The lowest point until the next income is under the safety minimum. The engine clamps `roomPerDay` to 0 then, so
   * the untracked rate must not be added: nothing can be spent without going further under the minimum.
   */
  belowMinimum: boolean;
  /** Days since the last balance, only when it is older than 30 days (the forecast is then far from reality). */
  staleBalanceDays?: number;
  /** Room above the safety minimum, per day, until the next income (engine `roomPerDay`). */
  roomPerDay: number;
  /** The next income, which ends the period the room per day is spread over. */
  nextIncome?: IncomeInfo;
  endOfMonth: CurvePoint;
  /** Lowest point between now and the next income. */
  lowPoint: CurvePoint;
  /** Untracked-spending rate already counted in every figure (minor units per day), 0 without a provision. */
  untrackedPerDay: number;
  /** False when no provision is estimated: the figures are then less reliable. */
  provisionActive: boolean;
  /** Where the untracked rate comes from: the chosen envelope or the measure of the past. */
  provisionSource: 'chosen' | 'measured' | 'none';
  upcoming: Upcoming[];
}

/**
 * The "Today" figures. The screen shows one daily figure, the ceiling: the engine's `roomPerDay` (what is left above
 * the safety minimum until the next income, after the provision) plus the untracked rate the provision already counts.
 * The two parts are returned too, for the "see the detail" explanation.
 */
export function todayModel(d: BudgetData, today: Day): TodayModel | undefined {
  const tv = todayViewOrHorizon(d, today);
  if (!tv) return undefined;
  const rate = projectionRate(d, today);
  const belowMinimum = tv.lowPoint.balance < d.budget.minBalance;
  return {
    ceilingPerDay: belowMinimum ? 0 : tv.roomPerDay + (rate.active ? tv.dailyRate : 0),
    belowMinimum,
    staleBalanceDays: staleDays(latestCheckpoint(d)?.date, today),
    roomPerDay: tv.roomPerDay,
    nextIncome: tv.nextIncome ? incomeOn(d, tv.nextIncome) : undefined,
    endOfMonth: tv.endOfMonth,
    lowPoint: tv.lowPoint,
    untrackedPerDay: tv.dailyRate,
    provisionActive: rate.active,
    provisionSource: rate.source,
    upcoming: tv.upcoming,
  };
}

/** The figures of the "see the detail" explanation: the ceiling and the two parts that add up to it. */
export function todayParts(
  model: Pick<TodayModel, 'roomPerDay' | 'untrackedPerDay' | 'provisionActive' | 'belowMinimum'>,
  exponent = 2,
): { ceiling: number; rate: number; room: number } {
  if (model.belowMinimum) return { ceiling: 0, rate: 0, room: 0 };
  return ceilingParts(
    model.roomPerDay,
    model.provisionActive ? model.untrackedPerDay : 0,
    exponent,
  );
}
