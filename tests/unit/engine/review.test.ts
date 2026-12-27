import { describe, expect, it } from 'vitest';
import {
  applyScenario,
  balanceAt,
  closeMonth,
  flowBetween,
  monthSummary,
  occurrencesBetween,
} from '../../../src/engine';
import { cents, cp, datasetA, empty, item } from './fixtures';

const spreadItem = (extra = {}) =>
  item('t', 'Tax', 'recurring', 120000, {
    dayOfMonth: 10,
    start: '2026-01-10',
    spread: { installments: 12 },
    ...extra,
  });

describe('spread items', () => {
  it('stop at their end date', () => {
    const d = empty({ items: [spreadItem({ end: '2026-03-31' })] });
    expect(
      occurrencesBetween(d, '2026-01-01', '2026-12-31').filter((o) => o.itemId === 't'),
    ).toHaveLength(3);
  });
  it('are removed from the future by a scenario and stopped by an event', () => {
    const base = empty({ items: [spreadItem()], checkpoints: [cp('a', '2026-02-01', 0)] });
    const removed = applyScenario(base, { id: 's', name: 's', remove: ['t'], changes: [] });
    expect(flowBetween(removed, '2026-02-01', '2026-12-31').expenses).toBe(0);
    const stopped = {
      ...base,
      events: [{ id: 'e', name: 'e', date: '2026-04-01', activates: [], stops: ['t'] }],
    };
    expect(
      occurrencesBetween(stopped, '2026-01-01', '2026-12-31').filter((o) => o.itemId === 't'),
    ).toHaveLength(3);
  });
  it('never date an installment before the start date', () => {
    const d = empty({ items: [spreadItem({ dayOfMonth: 5, start: '2026-01-10' })] });
    const first = occurrencesBetween(d, '2026-01-01', '2026-12-31').find((o) => o.itemId === 't')!;
    expect(first.date).toBe('2026-01-10');
  });
  it('an invalid installment count yields nothing instead of crashing', () => {
    const d = empty({ items: [spreadItem({ spread: { installments: 0 } })] });
    expect(occurrencesBetween(d, '2026-01-01', '2026-12-31')).toEqual([]);
  });
});

describe('shared items', () => {
  it('savings items are never shared', () => {
    const d = empty({
      items: [
        item('s', 'Savings', 'savings', 1000, {
          dayOfMonth: 5,
          sharing: { person: 'X', rateBp: 5000, start: '2026-01-01' },
        }),
      ],
    });
    expect(
      occurrencesBetween(d, '2026-01-01', '2026-03-31').filter((o) => o.nature === 'reimbursement'),
    ).toEqual([]);
  });
});

describe('empty and invalid input', () => {
  it('a day of month of 0 is clamped to the 1st, not silently dropped', () => {
    const d = empty({
      items: [item('p', 'P', 'recurring', 1000, { dayOfMonth: 0 })],
      checkpoints: [cp('a', '2025-12-31', 0)],
    });
    expect(balanceAt(d, '2026-02-28')).toBe(-2000);
  });
});

describe('closed months propagate (§7.9)', () => {
  it('the next month starts from the closed balance', () => {
    const d = datasetA();
    d.actuals = [{ itemId: 'subs', month: '2026-11', amount: cents(25) + 3200 }];
    const closed = closeMonth(d, '2026-11');
    const frozen = monthSummary(closed, '2026-11').actual.closingBalance;
    expect(balanceAt(closed, '2026-11-30')).toBe(frozen);
    expect(monthSummary(closed, '2026-12').planned.opening).toBe(frozen);
  });
  it('closing a second month leaves the first untouched', () => {
    const one = closeMonth(datasetA(), '2026-11');
    const first = monthSummary(one, '2026-11');
    const two = closeMonth(one, '2026-12');
    expect(monthSummary(two, '2026-11')).toEqual(first);
  });
});
