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
/** Id of the reference budget in the scenario comparison: reserved, no stored scenario may use it. */
export const CURRENT_ID = 'current';

export interface Extras {
  scenarios: Scenario[];
  disabledEvents: BudgetEvent[];
}

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const strings = (x: unknown): x is string[] =>
  Array.isArray(x) && x.every((s) => typeof s === 'string');

/** A scenario the screens can read. `current` is the reference budget's id, so it is never a stored one. */
export function isScenario(x: unknown): x is Scenario {
  return (
    isRecord(x) &&
    typeof x.id === 'string' &&
    x.id !== CURRENT_ID &&
    typeof x.name === 'string' &&
    strings(x.remove) &&
    Array.isArray(x.changes) &&
    x.changes.every((c) => isRecord(c) && typeof c.itemId === 'string')
  );
}

export function isParkedEvent(x: unknown): x is BudgetEvent {
  return (
    isRecord(x) &&
    typeof x.id === 'string' &&
    typeof x.name === 'string' &&
    typeof x.date === 'string' &&
    (x.end === undefined || typeof x.end === 'string') &&
    strings(x.activates) &&
    strings(x.stops)
  );
}

/** Malformed entries (an old or hand-edited settings file) are dropped instead of breaking the screens. */
export function readExtras(settings: AppSettings): Extras {
  const raw = settings as AppSettings & Partial<Record<keyof Extras, unknown>>;
  return {
    scenarios: Array.isArray(raw.scenarios) ? raw.scenarios.filter(isScenario) : [],
    disabledEvents: Array.isArray(raw.disabledEvents)
      ? raw.disabledEvents.filter(isParkedEvent)
      : [],
  };
}

/** The partial settings update that stores new extras (cast: AppSettings does not know these keys). */
export function extrasUpdate(change: Partial<Extras>): Partial<AppSettings> {
  return change as unknown as Partial<AppSettings>;
}
