import { describe, expect, it } from 'vitest';
import { validateBudgetData, closeMonth } from '../../../src/engine';
import { datasetA, empty, item } from './fixtures';

describe('validateBudgetData', () => {
  it('accepts valid data, including closed months', () => {
    expect(validateBudgetData(datasetA())).toEqual([]);
    expect(validateBudgetData(closeMonth(datasetA(), '2026-11'))).toEqual([]);
    expect(validateBudgetData(empty())).toEqual([]);
  });
  it('rejects non-objects and missing sections', () => {
    expect(validateBudgetData(null)).not.toEqual([]);
    expect(validateBudgetData({})).not.toEqual([]);
    const { items, ...rest } = datasetA();
    void items;
    expect(validateBudgetData(rest).join()).toContain('items');
  });
  it('rejects floats, bad dates and out-of-range values', () => {
    const bad = (mutate: (d: ReturnType<typeof datasetA>) => void, expected: string) => {
      const d = datasetA();
      mutate(d);
      expect(validateBudgetData(d).join()).toContain(expected);
    };
    bad((d) => (d.checkpoints[0]!.amount = 10.5), 'checkpoints[0]');
    bad((d) => (d.checkpoints[0]!.date = '2026-13-01'), 'checkpoints[0]');
    bad((d) => (d.items[0]!.dayOfMonth = 32), 'dayOfMonth');
    bad(
      (d) => d.items.push(item('x', 'X', 'recurring', 1, { spread: { installments: 0 } })),
      'installments',
    );
    bad(
      (d) =>
        d.items.push(
          item('y', 'Y', 'recurring', 1, {
            sharing: { person: 'P', rateBp: 10001, start: '2026-01-01' },
          }),
        ),
      'sharing',
    );
    bad((d) => (d.budget.overdraft = -1), 'overdraft');
    bad((d) => ((d.items[0] as { type: string }).type = 'weird'), 'type');
  });
});
