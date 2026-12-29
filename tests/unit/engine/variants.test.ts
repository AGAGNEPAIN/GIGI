import { describe, expect, it } from 'vitest';
import {
  closeMonth,
  monthlyTable,
  normalizeBudgetData,
  occurrencesBetween,
  validateBudgetData,
  type BudgetData,
  type BudgetEvent,
} from '../../../src/engine';
import { cents, datasetA, item } from './fixtures';

/** The months from January to May 2027 in which an item counts. */
const months = (d: BudgetData, id: string) =>
  occurrencesBetween(d, '2027-01-01', '2027-05-31')
    .filter((o) => o.itemId === id)
    .map((o) => o.month);
const event = (change: Partial<BudgetEvent>): BudgetEvent => ({
  id: 'e',
  name: 'Event',
  date: '2027-03-01',
  activates: [],
  stops: [],
  ...change,
});

describe('data of an older version with events and scenarios', () => {
  it('writes what an event did in the dates of its items', () => {
    const d = datasetA();
    d.items.push(
      item('rent2', 'New rent', 'recurring', cents(950), { dayOfMonth: 5, start: '2030-01-01' }),
    );
    d.events = [event({ activates: ['rent2'], stops: ['rent'] })];
    const read = normalizeBudgetData(d);
    expect(months(read, 'rent')).toEqual(['2027-01', '2027-02']);
    expect(months(read, 'rent2')).toEqual(['2027-03', '2027-04', '2027-05']);
    expect(read.events).toEqual([]);
    expect(validateBudgetData(read)).toEqual([]);
  });

  it('keeps the end of an event and the earlier end of an item', () => {
    const d = datasetA();
    d.items = d.items.map((p) => (p.id === 'car' ? { ...p, end: '2027-01-31' } : p));
    d.events = [event({ activates: ['rent'], stops: ['car'], end: '2027-04-30' })];
    const read = normalizeBudgetData(d);
    expect(months(read, 'rent')).toEqual(['2027-03', '2027-04']);
    expect(months(read, 'car')).toEqual(['2027-01']);
  });

  it('leaves out the events that were switched off', () => {
    const d = datasetA();
    d.events = [event({ stops: ['rent'], enabled: false })];
    expect(normalizeBudgetData(d)).toEqual(datasetA());
  });

  it('drops an item that was stopped before it started, with its real amounts', () => {
    const d = datasetA();
    d.items = d.items.map((p) => (p.id === 'rent' ? { ...p, start: '2027-06-01' } : p));
    d.actuals = [{ itemId: 'rent', month: '2027-06', amount: 1 }];
    d.events = [event({ stops: ['rent'] })];
    const read = normalizeBudgetData(d);
    expect(read.items.some((p) => p.id === 'rent')).toBe(false);
    expect(read.actuals).toEqual([]);
    expect(validateBudgetData(read)).toEqual([]);
  });

  it('drops the scenarios without changing a figure, a closed month or the data it is given', () => {
    const d = closeMonth(datasetA(), '2026-10');
    d.scenarios = [{ id: 's', name: 'No car', remove: ['car'], changes: [] }];
    const before = structuredClone(d);
    const read = normalizeBudgetData(d);
    expect(read).toEqual({ ...before, scenarios: [] });
    expect(monthlyTable(read, '2026-10', 6)).toEqual(monthlyTable(d, '2026-10', 6));
    expect(d).toEqual(before);
  });
});
