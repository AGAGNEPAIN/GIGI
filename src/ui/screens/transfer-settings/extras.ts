import type { BudgetEvent, Scenario } from '../../../engine';
import type { AppSettings } from '../../../storage/repository';

/**
 * Data that the engine's `BudgetData` has no field for. It is stored next to the app settings (the repository
 * keeps unknown keys of the settings document), under keys owned by this screen group:
 *
 * - `scenarios`: the saved variants of the budget (engine type `Scenario`);
 * - `disabledEvents`: events switched off in the Events list. A disabled event is taken out of `data.events`
 *   (the engine applies every event it finds) and parked here so that switching it on restores it unchanged.
 *
 * Proposal for the engine: add `scenarios: Scenario[]` and an `enabled?: boolean` flag on `BudgetEvent` to
 * `BudgetData` (validated by `validateBudgetData`, included in backups), then delete this file.
 */
export interface Extras {
  scenarios: Scenario[];
  disabledEvents: BudgetEvent[];
}

export function readExtras(settings: AppSettings): Extras {
  const raw = settings as AppSettings & Partial<Extras>;
  return {
    scenarios: Array.isArray(raw.scenarios) ? raw.scenarios : [],
    disabledEvents: Array.isArray(raw.disabledEvents) ? raw.disabledEvents : [],
  };
}

/** The partial settings update that stores new extras (cast: AppSettings does not know these keys). */
export function extrasUpdate(change: Partial<Extras>): Partial<AppSettings> {
  return change as unknown as Partial<AppSettings>;
}
