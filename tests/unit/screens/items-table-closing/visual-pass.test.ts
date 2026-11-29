import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { buildTableView } from '../../../../src/ui/screens/items-table-closing/table-model';
import {
  newValues,
  parsePrefill,
} from '../../../../src/ui/screens/items-table-closing/item-form-model';
import { dayWithYearPlain } from '../../../../src/ui/screens/items-table-closing/names';

const TODAY = '2026-11-28';

describe('table cell statuses', () => {
  const view = buildTableView(fictionalBudget(), TODAY);
  const row = (id: string) => view.blocks.flatMap((b) => b.rows).find((r) => r.id === id)!;

  it('draws a charge as real once its day has passed, and a later one as planned', () => {
    expect(row('rent').statuses[0]).toBe('actual'); // the 5th
    expect(row('salary').statuses[0]).toBe('planned'); // the 28th is today
  });
  it('keeps variable items and the untracked estimate planned until a real amount exists', () => {
    expect(row('groceries').statuses[0]).toBe('planned');
    expect(row('untracked').statuses[0]).toBe('planned');
    const data = fictionalBudget();
    data.actuals.push({ itemId: 'groceries', month: '2026-11', amount: 26800 });
    const withReal = buildTableView(data, TODAY).blocks.flatMap((b) => b.rows);
    expect(withReal.find((r) => r.id === 'groceries')!.statuses[0]).toBe('actual');
  });
  it('draws future months as planned', () => {
    expect(row('rent').statuses[1]).toBe('planned');
  });
});

describe('prefill of the savings form', () => {
  it('reads a goal in minor units and ignores an invalid one', () => {
    expect(parsePrefill({ goal: '120000' }).goal).toBe(120000);
    expect(parsePrefill({ goal: '-5' }).goal).toBeUndefined();
    expect(parsePrefill({ goal: '0' }).goal).toBeUndefined();
  });
  it('starts a savings plan on the first of the month of the chosen day', () => {
    const v = newValues('savings', TODAY, 'Épargne', { date: '2026-12-28', goal: 120000 });
    expect(v.start).toBe('2026-12-01');
    expect(v.dayOfMonth).toBe(28);
    expect(v.goalText).toBe('1200');
  });
  it('keeps the chosen day as the start of a recurring item', () => {
    expect(newValues('recurring', TODAY, 'Autre', { date: '2026-11-20' }).start).toBe('2026-11-20');
  });
});

describe('plain day format of the form boxes', () => {
  it('writes the first of the month as a number', () => {
    expect(dayWithYearPlain('2026-12-01')).toBe('1 déc. 2026');
    expect(dayWithYearPlain('2024-01-15')).toBe('15 janv. 2024');
  });
});
