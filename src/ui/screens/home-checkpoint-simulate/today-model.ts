import {
  dailyRate,
  todayView,
  type BudgetData,
  type CurvePoint,
  type Day,
  type Upcoming,
} from '../../../engine';
import { incomeOn, type IncomeInfo } from './income';

export interface TodayModel {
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
  upcoming: Upcoming[];
}

/**
 * The "Today" figures. The mockup shows the untracked rate ("33 € par jour") as the daily budget; the engine's
 * daily budget is `roomPerDay` (what is left above the safety minimum until the next income, after the provision).
 * Both are returned so the screen can present them separately and honestly.
 */
export function todayModel(d: BudgetData, today: Day): TodayModel | undefined {
  const tv = todayView(d, today);
  if (!tv) return undefined;
  const rate = dailyRate(d);
  return {
    roomPerDay: tv.roomPerDay,
    nextIncome: tv.nextIncome ? incomeOn(d, tv.nextIncome) : undefined,
    endOfMonth: tv.endOfMonth,
    lowPoint: tv.lowPoint,
    untrackedPerDay: tv.dailyRate,
    provisionActive: rate.active,
    upcoming: tv.upcoming,
  };
}
