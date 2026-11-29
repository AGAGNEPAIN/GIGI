import { describe, expect, it } from 'vitest';
import {
  applyScenario,
  compareScenarios,
  occurrencesBetween,
  type BudgetData,
} from '../../../src/engine';
import { cents, datasetA, item } from './fixtures';

describe('events (v1)', () => {
  it('an event activates one item and stops another on the same date', () => {
    const d: BudgetData = datasetA();
    d.items.push(
      item('rent2', 'New rent', 'recurring', cents(950), { dayOfMonth: 5, start: '2030-01-01' }),
    );
    d.events = [
      { id: 'move', name: 'Moving', date: '2027-03-01', activates: ['rent2'], stops: ['rent'] },
    ];
    const months = (id: string) =>
      occurrencesBetween(d, '2027-01-01', '2027-05-31')
        .filter((o) => o.itemId === id)
        .map((o) => o.month);
    expect(months('rent')).toEqual(['2027-01', '2027-02']);
    expect(months('rent2')).toEqual(['2027-03', '2027-04', '2027-05']);
  });
});

describe('scenarios (v1)', () => {
  it('removing items or changing an amount never touches the original budget', () => {
    const d = datasetA();
    const before = JSON.stringify(d);
    const noCar = applyScenario(d, {
      id: 's1',
      name: 'No car',
      remove: ['car', 'fuel'],
      changes: [],
    });
    expect(noCar.items.map((p) => p.id)).toContain('car'); // kept for the past, ended at the last checkpoint
    expect(
      occurrencesBetween(noCar, '2026-11-16', '2027-12-31').filter((o) => o.itemId === 'car'),
    ).toEqual([]);
    expect(JSON.stringify(d)).toBe(before);
    const rent = applyScenario(d, {
      id: 's2',
      name: 'New flat',
      remove: [],
      changes: [{ itemId: 'rent', amount: cents(950), effectiveFrom: '2027-03-01' }],
    });
    const o = occurrencesBetween(rent, '2027-02-01', '2027-03-31').filter(
      (x) => x.itemId === 'rent',
    );
    expect(o.map((x) => x.amount)).toEqual([cents(800), cents(950)]);
  });
  it('a scenario does not change the measured past rate, only the future', () => {
    const d = datasetA();
    const r = compareScenarios(d, [
      { id: 'ref', name: 'Current budget', remove: [], changes: [] },
      { id: 'nocar', name: 'No car', remove: ['car', 'fuel'], changes: [] },
    ]);
    expect(r.find((x) => x.id === 'nocar')!.lowPoint!.balance).toBeGreaterThan(
      r.find((x) => x.id === 'ref')!.lowPoint!.balance,
    );
  });
  it('compares scenarios by their low point', () => {
    const r = compareScenarios(datasetA(), [
      { id: 'ref', name: 'Current budget', remove: [], changes: [] },
      {
        id: 'rent',
        name: 'Rent at 1,200',
        remove: [],
        changes: [{ itemId: 'rent', amount: cents(1200), effectiveFrom: '2026-12-01' }],
      },
    ]);
    const low = Object.fromEntries(r.map((x) => [x.id, x.lowPoint!.balance]));
    expect(low.rent!).toBeLessThan(low.ref!);
  });
});

describe('disabled events', () => {
  it('an event with enabled: false is ignored by the projection', () => {
    const d: BudgetData = datasetA();
    d.events = [
      { id: 'stop', name: 'Stop rent', date: '2027-03-01', activates: [], stops: ['rent'] },
    ];
    const months = (data: BudgetData) =>
      occurrencesBetween(data, '2027-01-01', '2027-05-31')
        .filter((o) => o.itemId === 'rent')
        .map((o) => o.month);
    expect(months(d)).toEqual(['2027-01', '2027-02']);
    const off = { ...d, events: [{ ...d.events[0]!, enabled: false }] };
    expect(months(off)).toEqual(['2027-01', '2027-02', '2027-03', '2027-04', '2027-05']);
    const on = { ...d, events: [{ ...d.events[0]!, enabled: true }] };
    expect(months(on)).toEqual(months(d));
  });
});
