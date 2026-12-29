import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { monthlyTable, type BudgetData } from '../../../../src/engine';
import {
  categoryList,
  moveToCategory,
} from '../../../../src/ui/screens/items-table-closing/category-model';

const withCategories = (categories: Record<string, string>): BudgetData => {
  const data = fictionalBudget();
  return {
    ...data,
    items: data.items.map((i) => ({ ...i, category: categories[i.id] ?? i.category })),
  };
};
const outline = (data: BudgetData) =>
  categoryList(data.items).map((c) => [c.category, c.items.map((i) => i.id)]);

describe('categories of the charges', () => {
  it('lists them in alphabetical order, whatever the case, and the charges without one last', () => {
    expect(outline(withCategories({ power: 'logement ', internet: '', car: 'Énergie' }))).toEqual([
      ['Abonnements', ['subs']],
      ['Énergie', ['car']],
      ['Logement', ['power', 'rent']],
      ['', ['internet']],
    ]);
  });

  it('leaves out savings and day-to-day items kept from older versions', () => {
    const data = fictionalBudget();
    const savings = { ...data.items[0]!, id: 'trip', type: 'savings' as const, category: 'Voyage' };
    const names = categoryList([...data.items, savings]).map((c) => c.category);
    expect(names).toEqual(['Abonnements', 'Assurances', 'Énergie', 'Logement', 'Télécom']);
  });

  it('moves charges without touching an amount or the original data', () => {
    const data = fictionalBudget();
    const before = structuredClone(data);
    const next = moveToCategory(data, ['power', 'internet'], '  Maison ');
    expect(outline(next)).toEqual([
      ['Abonnements', ['subs']],
      ['Assurances', ['car']],
      ['Logement', ['rent']],
      ['Maison', ['power', 'internet']],
    ]);
    expect(monthlyTable(next, '2026-11', 12)).toEqual(monthlyTable(data, '2026-11', 12));
    expect(data).toEqual(before);
  });

  it('keeps names to a length that fits', () => {
    const next = moveToCategory(fictionalBudget(), ['rent'], 'x'.repeat(80));
    expect(next.items.find((i) => i.id === 'rent')!.category).toHaveLength(40);
  });
});
