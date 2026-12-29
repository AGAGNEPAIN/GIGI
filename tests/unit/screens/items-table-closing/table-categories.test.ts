import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import type { BudgetData } from '../../../../src/engine';
import {
  buildTableView,
  categoryEntries,
  hasSharedCategory,
  type TableEntry,
} from '../../../../src/ui/screens/items-table-closing/table-model';

const TODAY = '2026-11-28';
const withCategories = (categories: Record<string, string>): BudgetData => {
  const data = fictionalBudget();
  return {
    ...data,
    items: data.items.map((i) => ({ ...i, category: categories[i.id] ?? i.category })),
  };
};
const rowsOf = (data: BudgetData) =>
  buildTableView(data, TODAY, 3).blocks.find((b) => b.id === 'fixed')!.rows;
const outline = (entries: TableEntry[]) =>
  entries.map((e) =>
    e.kind === 'category'
      ? `${e.category} (${e.count})`
      : `${e.child ? '  ' : ''}${e.row.label}${e.category ? ` · ${e.category}` : ''}`,
  );

describe('charges by category', () => {
  const data = withCategories({ power: 'Logement', internet: 'Abonnements' });

  it('gathers the categories with several charges, then the charges alone in theirs', () => {
    expect(outline(categoryEntries(rowsOf(data)))).toEqual([
      'Logement (2)',
      '  Loyer ou crédit',
      '  Électricité',
      'Abonnements (2)',
      '  Internet',
      '  Abonnements',
      'Assurance auto · Assurances',
    ]);
  });

  it('adds up each category month by month, and the whole matches the charges', () => {
    const real = { ...data, actuals: [{ itemId: 'power', month: '2026-12', amount: 12000 }] };
    const view = buildTableView(real, TODAY, 3);
    const entries = categoryEntries(view.blocks.find((b) => b.id === 'fixed')!.rows);
    expect(entries.find((e) => e.kind === 'category')).toMatchObject({
      values: [89000, 92000, 89000],
    });
    const sum = (i: number) =>
      entries.reduce(
        (s, e) => s + (e.kind === 'category' ? e.values[i]! : e.child ? 0 : e.row.values[i]!),
        0,
      );
    expect([0, 1, 2].map(sum)).toEqual(view.charges);
  });

  it('hides the rows of a folded category and keeps its total', () => {
    const entries = categoryEntries(rowsOf(data), (key) => key === 'logement');
    expect(outline(entries)).toEqual([
      'Logement (2)',
      'Abonnements (2)',
      '  Internet',
      '  Abonnements',
      'Assurance auto · Assurances',
    ]);
    expect(entries[0]).toMatchObject({ open: false, values: [89000, 89000, 89000] });
  });

  it('does not tell "Logement" from " logement", and leaves a charge without a category alone', () => {
    const loose = withCategories({ power: ' logement', internet: '', subs: ' ' });
    expect(outline(categoryEntries(rowsOf(loose)))).toEqual([
      'Logement (2)',
      '  Loyer ou crédit',
      '  Électricité',
      'Internet',
      'Assurance auto · Assurances',
      'Abonnements',
    ]);
    expect(hasSharedCategory(withCategories({ internet: '', subs: '' }).items)).toBe(false);
  });

  it('knows when there is something to gather: savings and variable items do not count', () => {
    expect(hasSharedCategory(data.items)).toBe(true);
    expect(hasSharedCategory(fictionalBudget().items)).toBe(false);
    expect(hasSharedCategory(withCategories({ fuel: 'Logement' }).items)).toBe(false);
  });
});
