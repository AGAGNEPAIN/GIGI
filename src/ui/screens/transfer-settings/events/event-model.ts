import {
  amountAt,
  dayOfMonthOf,
  monthOf,
  type BudgetData,
  type BudgetEvent,
  type Day,
  type Item,
  type Month,
} from '../../../../engine';
import { uniqueId } from '../ids';

// ---------------------------------------------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------------------------------------------

/** When an event applies, in the words of the list ("Dès le 1er mars 2027", "Jusqu’en juin 2027", "Juillet 2027"). */
export type EventWhen =
  | { kind: 'from'; date: Day }
  | { kind: 'until'; month: Month }
  | { kind: 'during'; month: Month }
  | { kind: 'range'; from: Day; to: Day };

export function eventWhen(e: Pick<BudgetEvent, 'date' | 'end'>, today: Day): EventWhen {
  if (e.end === undefined) return { kind: 'from', date: e.date };
  if (monthOf(e.end) === monthOf(e.date)) return { kind: 'during', month: monthOf(e.date) };
  if (e.date <= today) return { kind: 'until', month: monthOf(e.end) };
  return { kind: 'range', from: e.date, to: e.end };
}

/** Number of different items an event touches. */
export function linkedCount(e: Pick<BudgetEvent, 'activates' | 'stops'>): number {
  return new Set([...e.activates, ...e.stops]).size;
}

export interface EventRow {
  id: string;
  name: string;
  /** First day the event applies (the sort key). */
  date: Day;
  when: EventWhen;
  linked: number;
  enabled: boolean;
}

/** The events of the budget (switched on) and the parked ones (switched off), by date then name. */
export function eventRows(data: BudgetData, parked: BudgetEvent[], today: Day): EventRow[] {
  const row = (e: BudgetEvent, enabled: boolean): EventRow => ({
    id: e.id,
    name: e.name,
    date: e.date,
    when: eventWhen(e, today),
    linked: linkedCount(e),
    enabled,
  });
  return [...data.events.map((e) => row(e, true)), ...parked.map((e) => row(e, false))].sort(
    (a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name),
  );
}

export interface EventToggle {
  data: BudgetData;
  parked: BudgetEvent[];
  /** Set when switching on is refused: every item the event touched has been deleted since it was parked. */
  refused?: 'no-items';
}

/**
 * Switches an event on or off. The engine applies every event of `data.events`, so a switched-off event is
 * moved to `parked` (kept unchanged) and moved back when switched on. When switching on, item ids that no longer
 * exist are dropped (the engine rejects an event that points at a deleted item); an event left with no item at
 * all is refused. The event is never left in both lists, nor in neither.
 */
export function setEventEnabled(
  data: BudgetData,
  parked: BudgetEvent[],
  id: string,
  enabled: boolean,
): EventToggle {
  if (enabled) {
    const event = parked.find((e) => e.id === id);
    if (!event) return { data, parked };
    const known = new Set(data.items.map((p) => p.id));
    const cleaned: BudgetEvent = {
      ...event,
      activates: event.activates.filter((i) => known.has(i)),
      stops: event.stops.filter((i) => known.has(i)),
    };
    if (cleaned.activates.length + cleaned.stops.length === 0)
      return { data, parked, refused: 'no-items' };
    return {
      data: { ...data, events: [...data.events.filter((e) => e.id !== id), cleaned] },
      parked: parked.filter((e) => e.id !== id),
    };
  }
  const event = data.events.find((e) => e.id === id);
  if (!event) return { data, parked };
  return {
    data: { ...data, events: data.events.filter((e) => e.id !== id) },
    parked: [...parked.filter((e) => e.id !== id), event],
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Form
// ---------------------------------------------------------------------------------------------------------------

export type EventMode = 'activate' | 'stop';

export interface EventFormValues {
  name: string;
  mode: EventMode;
  date: Day;
  end?: Day;
  /** Both lists are kept whatever the mode shown, so nothing already stored is lost by editing. */
  activates: string[];
  stops: string[];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day ("2026-13-45" and "2026-02-30" are not). */
export function isRealDay(s: string | undefined): s is Day {
  if (s === undefined || !DAY.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * Starting values of the form. A new event can be pre-filled from the address (`?name=...&mode=stop&date=...&end=...
 * &items=rent,power`), which is how a link or a test opens the form already filled in.
 */
export function eventFormValues(
  event: BudgetEvent | undefined,
  today: Day,
  query: Record<string, string> = {},
): EventFormValues {
  if (!event) {
    const mode: EventMode = query.mode === 'stop' ? 'stop' : 'activate';
    const items = (query.items ?? '').split(',').filter((id) => id !== '');
    return {
      name: query.name ?? '',
      mode,
      date: isRealDay(query.date) ? query.date : today,
      end: isRealDay(query.end) ? query.end : undefined,
      activates: mode === 'activate' ? items : [],
      stops: mode === 'stop' ? items : [],
    };
  }
  return {
    name: event.name,
    mode: event.activates.length === 0 && event.stops.length > 0 ? 'stop' : 'activate',
    date: event.date,
    end: event.end,
    activates: [...event.activates],
    stops: [...event.stops],
  };
}

/** The items ticked for the mode being edited. */
export const selectedFor = (f: EventFormValues): string[] =>
  f.mode === 'activate' ? f.activates : f.stops;

/** Ticks or unticks an item in the list of the current mode. An item is never both activated and stopped. */
export function toggleItem(f: EventFormValues, itemId: string, on: boolean): EventFormValues {
  const key = f.mode === 'activate' ? 'activates' : 'stops';
  const other = key === 'activates' ? 'stops' : 'activates';
  const list = on ? [...new Set([...f[key], itemId])] : f[key].filter((id) => id !== itemId);
  return { ...f, [key]: list, [other]: on ? f[other].filter((id) => id !== itemId) : f[other] };
}

export type EventError = 'name' | 'items' | 'end';

export function validateEventForm(f: EventFormValues): EventError[] {
  const errors: EventError[] = [];
  if (f.name.trim() === '') errors.push('name');
  if (f.activates.length + f.stops.length === 0) errors.push('items');
  if (f.end !== undefined && f.end < f.date) errors.push('end');
  return errors;
}

/** The event to store. Unknown item ids (items deleted since) are dropped; an event left with no item is refused. */
export function buildEvent(
  f: EventFormValues,
  existing: BudgetEvent | undefined,
  itemIds: string[],
  takenIds: string[],
): BudgetEvent {
  const known = new Set(itemIds);
  const activates = f.activates.filter((id) => known.has(id));
  const stops = f.stops.filter((id) => known.has(id));
  if (activates.length + stops.length === 0) throw new NoItemsError();
  return {
    id: existing?.id ?? uniqueId(f.name, takenIds, 'event'),
    name: f.name.trim(),
    date: f.date,
    ...(f.end !== undefined ? { end: f.end } : {}),
    activates,
    stops,
  };
}

/** Thrown by `buildEvent` when no item of the form exists any more. */
export class NoItemsError extends Error {
  constructor() {
    super('The event touches no existing item');
  }
}

/** What an item shows in the checklist: its amount in force and its day ("950 € · le 5"; no day for a variable one). */
export interface ItemChoice {
  id: string;
  label: string;
  amount: number;
  day?: number;
}

export function itemChoices(items: Item[], today: Day): ItemChoice[] {
  return items.map((p) => ({
    id: p.id,
    label: p.label,
    amount: amountAt(p.versions, today > p.start ? today : p.start),
    day: p.type === 'variable' ? undefined : (p.dayOfMonth ?? dayOfMonthOf(p.start)),
  }));
}

/** Names of the items with these ids, in the order given (unknown ids are skipped). */
export function namesOf(ids: string[], items: Item[]): string[] {
  const label = new Map(items.map((p) => [p.id, p.label]));
  return ids.flatMap((id) => (label.has(id) ? [label.get(id)!] : []));
}
