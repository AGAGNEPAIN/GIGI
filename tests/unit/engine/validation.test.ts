import { describe, expect, it } from 'vitest';
import { validateBudgetData, normalizeBudgetData, closeMonth } from '../../../src/engine';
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
  it('bounds the installments of a spread item to 1..120', () => {
    const withInstallments = (n: number) => {
      const d = datasetA();
      d.items.push(item('x', 'X', 'recurring', 1, { spread: { installments: n } }));
      return validateBudgetData(d).join();
    };
    expect(withInstallments(1)).toBe('');
    expect(withInstallments(120)).toBe('');
    expect(withInstallments(121)).toContain('installments');
    expect(withInstallments(1_000_000)).toContain('installments');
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
  it('checks the real calendar, duplicate ids and dangling references', () => {
    const bad = (mutate: (d: ReturnType<typeof datasetA>) => void, expected: string) => {
      const d = datasetA();
      mutate(d);
      expect(validateBudgetData(d).join()).toContain(expected);
    };
    bad((d) => (d.checkpoints[0]!.date = '2026-02-31'), 'checkpoints[0]');
    bad((d) => (d.checkpoints[0]!.date = '2026-04-31'), 'checkpoints[0]');
    bad((d) => (d.items[1]!.id = d.items[0]!.id), 'duplicate id');
    bad((d) => (d.actuals = [{ itemId: 'nope', month: '2026-11', amount: 1 }]), 'unknown item');
    bad(
      (d) =>
        (d.events = [{ id: 'e', name: 'e', date: '2026-12-01', activates: ['nope'], stops: [] }]),
      'unknown item',
    );
    bad(
      (d) =>
        (d.events = [
          {
            id: 'e',
            name: 'e',
            date: '2026-12-01',
            activates: [1 as unknown as string],
            stops: [],
          },
        ]),
      'unknown item',
    );
    bad((d) => (d.items[0]!.end = '2025-01-01'), 'end before start');
    bad((d) => (d.checkpoints[1]!.id = d.checkpoints[0]!.id), 'duplicate id');
    bad((d) => (d.budget.currency.code = ''), 'currency.code');
  });
  it('checks the shape of closed months', () => {
    const d = closeMonth(datasetA(), '2026-11');
    const broken = structuredClone(d);
    (broken.closedMonths[0] as unknown as { actual: object }).actual = { closingBalance: 1 };
    expect(validateBudgetData(broken).join()).toContain('complete month summary');
    const dup = structuredClone(d);
    dup.closedMonths.push(structuredClone(dup.closedMonths[0]!));
    expect(validateBudgetData(dup).join()).toContain('duplicate month');
    const badLine = structuredClone(d);
    (badLine.closedMonths[0]!.lines as unknown[]).push({ id: 1 });
    expect(validateBudgetData(badLine).join()).toContain('lines[');
  });
});

describe('scenarios, disabled events and closedDays', () => {
  const base = () => {
    const d = datasetA();
    d.scenarios = [
      {
        id: 's',
        name: 'S',
        remove: ['rent'],
        changes: [{ itemId: 'power', amount: 1, effectiveFrom: '2027-01-01' }],
      },
    ];
    return d;
  };
  it('accepts valid scenarios, an old document without them, and a disabled event', () => {
    expect(validateBudgetData(base())).toEqual([]);
    const old = datasetA() as unknown as Record<string, unknown>;
    delete old.scenarios;
    expect(validateBudgetData(old)).toEqual([]);
    expect(normalizeBudgetData(old as never).scenarios).toEqual([]);
    const d = datasetA();
    d.events = [
      { id: 'e', name: 'e', date: '2026-12-01', activates: ['rent'], stops: [], enabled: false },
    ];
    expect(validateBudgetData(d)).toEqual([]);
  });
  it('rejects bad scenarios, a bad enabled flag and a bad closedDays', () => {
    const bad = (mutate: (d: ReturnType<typeof base>) => void, expected: string) => {
      const d = base();
      mutate(d);
      expect(validateBudgetData(d).join()).toContain(expected);
    };
    bad((d) => d.scenarios.push({ ...d.scenarios[0]! }), 'duplicate id');
    bad((d) => (d.scenarios[0]!.remove = ['nope']), 'scenarios[0].remove: unknown item');
    bad((d) => (d.scenarios[0]!.changes[0]!.itemId = 'nope'), 'changes[0]: unknown item');
    bad((d) => (d.scenarios[0]!.changes[0]!.amount = 1.5), 'amount: integer expected');
    bad((d) => (d.scenarios[0]!.id = 'current'), 'reserved');
    bad((d) => ((d as { scenarios: unknown }).scenarios = {}), 'scenarios: array expected');
    bad(
      (d) =>
        (d.events = [
          {
            id: 'e',
            name: 'e',
            date: '2026-12-01',
            activates: ['rent'],
            stops: [],
            enabled: 1 as never,
          },
        ]),
      'enabled: boolean expected',
    );
    const closed = closeMonth(datasetA(), '2026-11', 12);
    expect(validateBudgetData(closed)).toEqual([]);
    closed.closedMonths[0]!.closedDays = -1;
    expect(validateBudgetData(closed).join()).toContain('closedMonths[0]');
  });
  it('living (the frozen envelope of a closed month) is optional and checked when present', () => {
    const closed = closeMonth(datasetA(), '2026-11', 12);
    expect(validateBudgetData(closed)).toEqual([]); // absent: data from before this field loads unchanged
    for (const living of [
      { budget: 60000, spent: 0 },
      { budget: 0, spent: 12345 },
    ]) {
      closed.closedMonths[0]!.living = living;
      expect(validateBudgetData(closed)).toEqual([]);
    }
    for (const living of [
      { budget: -1, spent: 0 },
      { budget: 1, spent: -5 },
      { budget: 1.5, spent: 2 },
      { budget: 1 },
      'x',
      null,
    ]) {
      closed.closedMonths[0]!.living = living as never;
      expect(validateBudgetData(closed).join()).toContain('closedMonths[0]');
    }
  });
});
