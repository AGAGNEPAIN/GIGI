import {
  addDays,
  addMonths,
  endOfMonth,
  monthOf,
  occurrencesBetween,
  type BudgetData,
  type Day,
  type Income,
} from '../../../engine';

export interface IncomeInfo {
  date: Day;
  label: string;
  type: Income['type'];
  /** Minor units, positive. */
  amount: number;
}

function toInfo(d: BudgetData, itemId: string, date: Day, amount: number): IncomeInfo {
  const income = d.incomes.find((i) => i.id === itemId);
  return { date, label: income?.label ?? itemId, type: income?.type ?? 'base', amount };
}

/** The income that arrives on `day` (the largest one when several do), if any. */
export function incomeOn(d: BudgetData, day: Day): IncomeInfo | undefined {
  const found = occurrencesBetween(d, day, day)
    .filter((o) => o.nature === 'income' && o.date === day)
    .sort((a, b) => b.amount - a.amount)[0];
  return found ? toInfo(d, found.itemId, day, found.amount) : undefined;
}

/** The first income strictly after `after`, looking at most 13 months ahead. */
export function nextIncomeAfter(d: BudgetData, after: Day): IncomeInfo | undefined {
  const from = addDays(after, 1);
  const found = occurrencesBetween(d, from, endOfMonth(addMonths(monthOf(from), 13)))
    .filter((o) => o.nature === 'income' && o.date !== undefined)
    .sort((a, b) => (a.date! < b.date! ? -1 : a.date! > b.date! ? 1 : b.amount - a.amount))[0];
  return found ? toInfo(d, found.itemId, found.date!, found.amount) : undefined;
}

/** Message key of the word for an income ("salaire" for the base income, "revenu" otherwise). */
export function incomeWordKey(type: Income['type']): string {
  return type === 'base' ? 'hcs.incomeWord.base' : 'hcs.incomeWord.other';
}
