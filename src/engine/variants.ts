import { addDays } from './dates';
import type { BudgetData, Item } from './types';

/**
 * Older versions had events (from a date, items start or stop) and scenarios (variants to compare). The app has
 * neither any more. What an active event did is written in the dates of its items, so that every figure stays the
 * same; the events and the scenarios are then dropped. An item stopped before it started never counted: it goes.
 */
export function withoutEvents(d: BudgetData): BudgetData {
  if (d.events.length === 0 && d.scenarios.length === 0) return d;
  const dated = d.items.map((item) => {
    const p: Item = { ...item };
    for (const e of d.events) {
      if (e.enabled === false) continue;
      if (e.activates.includes(p.id)) {
        p.start = e.date;
        if (e.end !== undefined) p.end = e.end;
      }
      if (e.stops.includes(p.id)) {
        const eve = addDays(e.date, -1);
        p.end = p.end !== undefined && p.end < eve ? p.end : eve;
      }
    }
    return p;
  });
  const items = dated.filter((p) => p.end === undefined || p.end >= p.start);
  const ids = new Set(items.map((p) => p.id));
  return {
    ...d,
    items,
    actuals: d.actuals.filter((a) => ids.has(a.itemId)),
    events: [],
    scenarios: [],
  };
}
