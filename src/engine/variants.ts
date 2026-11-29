import { addDays } from './dates';
import type { BudgetData, Item } from './types';

/** Items as modified by events (an event activates or stops items at a date). */
export function effectiveItems(d: BudgetData): Item[] {
  if (d.events.length === 0) return d.items;
  const items = d.items.map((p) => ({ ...p }));
  for (const e of d.events) {
    for (const p of items) {
      if (e.activates.includes(p.id)) {
        p.start = e.date;
        if (e.end !== undefined) p.end = e.end;
      }
      if (e.stops.includes(p.id)) {
        const eve = addDays(e.date, -1);
        p.end = p.end !== undefined && p.end < eve ? p.end : eve;
      }
    }
  }
  return items;
}

export interface Scenario {
  id: string;
  name: string;
  remove: string[];
  changes: {
    itemId: string;
    amount?: number;
    effectiveFrom?: string;
    dayOfMonth?: number;
    start?: string;
    end?: string;
  }[];
}

/**
 * A variant of the budget; never mutates the original. Scenarios apply from the last checkpoint on,
 * so the past (and therefore the measured untracked-spending rate) is unchanged.
 */
export function applyScenario(d: BudgetData, s: Scenario): BudgetData {
  const anchor = d.checkpoints.reduce<string | undefined>(
    (m, c) => (m === undefined || c.date > m ? c.date : m),
    undefined,
  );
  const items = d.items
    .map((p) => {
      if (!s.remove.includes(p.id)) return p;
      return anchor === undefined
        ? undefined
        : { ...p, end: p.end !== undefined && p.end < anchor ? p.end : anchor };
    })
    .filter((p): p is Item => p !== undefined)
    .map((p) => {
      const c = s.changes.find((x) => x.itemId === p.id);
      if (!c) return p;
      const q: Item = { ...p };
      if (c.amount !== undefined) {
        const from = c.effectiveFrom ?? (anchor === undefined ? p.start : addDays(anchor, 1));
        q.versions = [
          ...p.versions.filter((v) => v.effectiveFrom < from),
          { effectiveFrom: from, amount: c.amount },
        ];
      }
      if (c.dayOfMonth !== undefined) q.dayOfMonth = c.dayOfMonth;
      if (c.start !== undefined) q.start = c.start;
      if (c.end !== undefined) q.end = c.end;
      return q;
    });
  return { ...d, items };
}
