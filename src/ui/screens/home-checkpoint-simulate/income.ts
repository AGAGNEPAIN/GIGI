import {
  asOf,
  occurrencesBetween,
  varies,
  type BudgetData,
  type Day,
  type Income,
} from '../../../engine';

export interface IncomeInfo {
  date: Day;
  label: string;
  type: Income['type'];
  /** It has no fixed day: `date` is the latest usual one. */
  varies?: boolean;
  /** Minor units, positive. */
  amount: number;
}

function toInfo(d: BudgetData, itemId: string, date: Day, amount: number): IncomeInfo {
  const income = d.incomes.find((i) => i.id === itemId);
  return {
    date,
    label: income?.label ?? itemId,
    type: income?.type ?? 'base',
    amount,
    ...(income && varies(income) ? { varies: true } : {}),
  };
}

/** The income that arrives on `day` (the largest one when several do), if any; as seen from `today` when it is given. */
export function incomeOn(data: BudgetData, day: Day, today?: Day): IncomeInfo | undefined {
  const d = today === undefined ? data : asOf(data, today);
  const found = occurrencesBetween(d, day, day)
    .filter((o) => o.nature === 'income')
    .sort((a, b) => b.amount - a.amount)[0];
  return found ? toInfo(d, found.itemId, day, found.amount) : undefined;
}

/** Message key of the word for an income ("salaire" for the base income, "revenu" otherwise). */
export function incomeWordKey(type: Income['type']): string {
  return type === 'base' ? 'hcs.incomeWord.base' : 'hcs.incomeWord.other';
}
