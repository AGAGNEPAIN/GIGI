import { describe, expect, it } from 'vitest';
import { createBackup, restoreBackup } from '../../../src/import-export';
import { BrowserStorage } from '../../../src/storage/browser-storage';
import { BudgetRepository } from '../../../src/storage/repository';
import { migrate } from '../../../src/storage/schema';
import { datasetA, empty, item } from '../engine/fixtures';

type Backend = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
const memory = (): Backend => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
};
const make = (b = memory()) => ({ b, repo: new BudgetRepository(new BrowserStorage('t:', b)) });

describe('corrupt or odd stored documents', () => {
  it('invalid JSON is reported as corrupt, not as a first launch, and survives a later save', async () => {
    const { b, repo } = make();
    b.setItem('t:budget', '{broken');
    expect(await repo.hasBudget()).toBe(true);
    expect((await repo.load()).status).toBe('corrupt');
    await repo.save(datasetA());
    expect(await repo.corruptBudgetText()).toBe('{broken');
    expect((await repo.load()).status).toBe('ok');
  });
  it('a stored null or array is corrupt, not a crash', async () => {
    for (const raw of ['null', '[]', '42']) {
      const { b, repo } = make();
      b.setItem('t:budget', raw);
      expect((await repo.load()).status).toBe('corrupt');
    }
  });
});

describe('restore keeps the previous budget', () => {
  it('an older backup cannot silently destroy newer work', async () => {
    const { repo } = make();
    const newer = datasetA();
    await repo.save(newer);
    const older = empty({ items: [item('x', 'X', 'recurring', 100, { dayOfMonth: 1 })] });
    await restoreBackup(createBackup(older, '2026-01-01'), repo);
    expect(await repo.load()).toEqual({ status: 'ok', data: older });
    const prev = JSON.parse((await repo.previousBudgetText())!);
    expect(prev.data).toEqual(newer);
  });
  it('a second restore keeps the original data in the older slot', async () => {
    const { repo } = make();
    const original = datasetA();
    await repo.save(original);
    const first = empty({ items: [item('x', 'X', 'recurring', 100, { dayOfMonth: 1 })] });
    const second = empty({ items: [item('y', 'Y', 'recurring', 200, { dayOfMonth: 2 })] });
    await restoreBackup(createBackup(first, '2026-01-01'), repo);
    await restoreBackup(createBackup(second, '2026-01-02'), repo);
    expect(await repo.load()).toEqual({ status: 'ok', data: second });
    expect(JSON.parse((await repo.previousBudgetText())!).data).toEqual(first);
    expect(JSON.parse((await repo.olderPreviousBudgetText())!).data).toEqual(original);
  });
  it('a third restore drops only the oldest copy, and clearAll removes both', async () => {
    const { repo } = make();
    const original = datasetA();
    await repo.save(original);
    const budgets = ['x', 'y', 'z'].map((id) =>
      empty({ items: [item(id, id, 'recurring', 100, { dayOfMonth: 1 })] }),
    );
    for (const b of budgets) await restoreBackup(createBackup(b, '2026-01-01'), repo);
    expect(JSON.parse((await repo.previousBudgetText())!).data).toEqual(budgets[1]);
    expect(JSON.parse((await repo.olderPreviousBudgetText())!).data).toEqual(budgets[0]);
    await repo.clearAll();
    expect(await repo.previousBudgetText()).toBeUndefined();
    expect(await repo.olderPreviousBudgetText()).toBeUndefined();
  });
});

describe('migrations are safe', () => {
  it('a throwing migration is reported, not propagated', () => {
    expect(
      migrate(
        1,
        {},
        {
          1: () => {
            throw new Error('boom');
          },
        },
        2,
      ),
    ).toEqual({ ok: false, reason: 'migration-failed', version: 1 });
  });
  it('a mutating migration cannot alter the caller data', () => {
    const input = { list: [1] };
    migrate(
      1,
      input,
      {
        1: (d) => {
          (d as typeof input).list.push(2);
          return d;
        },
      },
      2,
    );
    expect(input.list).toEqual([1]);
  });
  it('a failing migration at load is a corrupt result, never a crash', async () => {
    const { b } = make();
    b.setItem('t:budget', JSON.stringify({ schemaVersion: 1, data: datasetA() }));
    const repo = new BudgetRepository(
      new BrowserStorage('t:', b),
      {
        1: () => {
          throw new Error('boom');
        },
      },
      2,
    );
    expect((await repo.load()).status).toBe('corrupt');
  });
});
