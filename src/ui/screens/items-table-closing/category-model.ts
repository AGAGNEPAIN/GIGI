import type { BudgetData, Item } from '../../../engine';
import { categoryKey, isCharge } from './table-model';

/** A category as the charges make it: it exists as long as a charge is in it. */
export interface CategoryEntry {
  key: string;
  /** As it is written in the budget; empty for the charges without a category. */
  category: string;
  items: Item[];
}

export const CATEGORY_MAX_LENGTH = 40;

/** The categories of the charges, in alphabetical order; the charges without one come last. */
export function categoryList(items: Item[]): CategoryEntry[] {
  const byKey = new Map<string, CategoryEntry>();
  for (const item of items) {
    if (!isCharge(item)) continue;
    const key = categoryKey(item.category);
    const entry = byKey.get(key);
    if (entry) entry.items.push(item);
    else byKey.set(key, { key, category: item.category.trim(), items: [item] });
  }
  return [...byKey.values()]
    .map((e) => ({
      ...e,
      items: e.items.sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    }))
    .sort(
      (a, b) =>
        Number(a.key === '') - Number(b.key === '') || a.category.localeCompare(b.category, 'fr'),
    );
}

/** Puts these charges in a category. Nothing else changes: not an amount, not a date. */
export function moveToCategory(data: BudgetData, ids: string[], category: string): BudgetData {
  const moved = new Set(ids);
  const name = category.trim().slice(0, CATEGORY_MAX_LENGTH);
  return {
    ...data,
    items: data.items.map((i) => (moved.has(i.id) ? { ...i, category: name } : i)),
  };
}
