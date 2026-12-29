import { SvelteSet } from 'svelte/reactivity';
import { categoryEntries, categoryKey, plainEntries } from './table-model';
import type { TableBlock, TableEntry } from './table-model';

/** How the charges of the table are put in order: gathered by category, or by day of the month. */
export type TableOrder = 'category' | 'date';
const KEY = 'gigi.tableOrder';

function read(): TableOrder {
  try {
    return localStorage.getItem(KEY) === 'date' ? 'date' : 'category';
  } catch {
    return 'category';
  }
}

class Order {
  /** Kept on this device. */
  current = $state<TableOrder>(read());
  /** Folded categories. Only in memory: their names are the user's own words, which stay in the budget. */
  #folded = new SvelteSet<string>();

  set(order: TableOrder): void {
    this.current = order;
    try {
      localStorage.setItem(KEY, order);
    } catch {
      // Private mode: the choice lasts until the app is closed.
    }
  }

  toggle(category: string): void {
    const key = categoryKey(category);
    if (!this.#folded.delete(key)) this.#folded.add(key);
  }

  /** The lines of a block; only the charges have categories worth gathering. */
  entriesOf(block: TableBlock): TableEntry[] {
    return block.id === 'fixed' && this.current === 'category'
      ? categoryEntries(block.rows, (key) => this.#folded.has(key))
      : plainEntries(block.rows);
  }
}

export const tableOrder = new Order();
