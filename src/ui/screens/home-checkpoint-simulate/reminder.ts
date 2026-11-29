import { clampedDay, monthOf, type BudgetData, type Day } from '../../../engine';

/**
 * The in-app monthly reminder (a PWA cannot schedule notifications): from the reminder day of the calendar month of
 * `today` (clamped to the month length: day 31 in February is the 28th), and until a balance dated on or after that
 * day exists in the month, the home screen asks for a new balance.
 * No budget, no reminder day, or no balance to update (nothing to be "up to date" with yet): no reminder.
 */
export function isReminderDue(
  data: BudgetData | undefined,
  reminderDay: number | undefined,
  today: Day,
): boolean {
  if (!data || reminderDay === undefined || !Number.isFinite(reminderDay)) return false;
  if (data.checkpoints.length === 0) return false;
  const month = monthOf(today);
  const due = clampedDay(month, Math.max(1, Math.floor(reminderDay)));
  if (today < due) return false;
  return !data.checkpoints.some((c) => monthOf(c.date) === month && c.date >= due);
}
