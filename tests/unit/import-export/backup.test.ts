import { describe, expect, it } from 'vitest';
import { closeMonth, simulate } from '../../../src/engine';
import {
  backupFileName,
  createBackup,
  inspectBackup,
  restoreBackup,
} from '../../../src/import-export';
import { BrowserStorage } from '../../../src/storage/browser-storage';
import { BudgetRepository } from '../../../src/storage/repository';
import { cents, datasetA } from '../engine/fixtures';

const memory = (): Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'> => {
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

describe('backup and restore', () => {
  it('names the file with the day', () => {
    expect(backupFileName('2026-11-20')).toBe('gigi-sauvegarde-2026-11-20.json');
  });
  it('round trip: restoring a backup gives back identical data and identical results', async () => {
    const data = closeMonth(datasetA(), '2026-10');
    const text = createBackup(data, '2026-11-20');
    const repo = new BudgetRepository(new BrowserStorage('t:', memory()));
    const r = await restoreBackup(text, repo);
    expect(r.ok).toBe(true);
    const loaded = await repo.load();
    expect(loaded).toEqual({ status: 'ok', data });
    if (loaded.status !== 'ok') return;
    const purchase = { amount: cents(600), date: '2026-11-20', mode: 'once' as const };
    expect(simulate(loaded.data, purchase, '2026-11-20')).toEqual(
      simulate(data, purchase, '2026-11-20'),
    );
  });
  it('keeps the fields of older versions (envelope, exceptional amounts), without a schema change', () => {
    const d = datasetA();
    d.budget.untrackedMonthly = cents(600);
    d.checkpoints[1] = { ...d.checkpoints[1]!, exceptional: cents(40) };
    const r = inspectBackup(createBackup(d, '2026-11-20'));
    expect(r.ok && r.data).toEqual(d);
    expect(r.ok && r.summary.schemaVersion).toBe(1);
  });
  it('keeps the frozen living envelope of a closed month, and still reads a backup without it', async () => {
    const d = datasetA();
    d.budget.untrackedMonthly = cents(600);
    const closed = closeMonth(d, '2026-10');
    closed.closedMonths[0]!.living = { budget: cents(300), spent: cents(280) };
    const r = inspectBackup(createBackup(closed, '2026-11-20'));
    expect(r.ok && r.data).toEqual(closed);
    expect(r.ok && r.summary.schemaVersion).toBe(1);
    const repo = new BudgetRepository(new BrowserStorage('t:', memory()));
    expect((await restoreBackup(createBackup(closed, '2026-11-20'), repo)).ok).toBe(true);
    expect(await repo.load()).toEqual({ status: 'ok', data: closed });
    // A file written before the field existed: same month, no `living`.
    const older = structuredClone(closed);
    delete older.closedMonths[0]!.living;
    const old = inspectBackup(createBackup(older, '2026-11-20'));
    expect(old.ok && old.data.closedMonths[0]).not.toHaveProperty('living');
  });
  it('summarises the content before restoring', () => {
    const r = inspectBackup(createBackup(closeMonth(datasetA(), '2026-10'), '2026-11-20'));
    expect(r.ok && r.summary).toEqual({
      exportedOn: '2026-11-20',
      schemaVersion: 1,
      incomes: 1,
      items: 7,
      checkpoints: 2,
      closedMonths: 1,
    });
  });
  it('refuses a newer version and says which version is supported, writing nothing', async () => {
    const file = JSON.stringify({
      app: 'gigi',
      schemaVersion: 5,
      exportedOn: '2027-02-02',
      data: {},
    });
    expect(inspectBackup(file)).toEqual({
      ok: false,
      error: 'newer-version',
      fileVersion: 5,
      supportedVersion: 1,
    });
    const backend = memory();
    const repo = new BudgetRepository(new BrowserStorage('t:', backend));
    await repo.save(datasetA());
    const before = JSON.stringify(await repo.load());
    expect((await restoreBackup(file, repo)).ok).toBe(false);
    expect(JSON.stringify(await repo.load())).toBe(before);
  });
  it('refuses unreadable files, other apps and invalid data', async () => {
    expect(inspectBackup('not json')).toMatchObject({ ok: false, error: 'unreadable' });
    expect(inspectBackup('{"hello":1}')).toMatchObject({ ok: false, error: 'not-gigi' });
    expect(inspectBackup('null')).toMatchObject({ ok: false, error: 'not-gigi' });
    const broken = JSON.stringify({
      app: 'gigi',
      schemaVersion: 1,
      data: { ...datasetA(), checkpoints: [{ id: 'x', date: 'nope', amount: 1 }] },
    });
    const r = inspectBackup(broken);
    expect(r).toMatchObject({ ok: false, error: 'invalid-data' });
    const repo = new BudgetRepository(new BrowserStorage('t:', memory()));
    await restoreBackup(broken, repo);
    expect(await repo.hasBudget()).toBe(false);
  });
  it('migrates an older backup through the injected migrations', () => {
    const old = JSON.stringify({
      app: 'gigi',
      schemaVersion: 1,
      data: { ...datasetA(), events: undefined },
    });
    const r = inspectBackup(old, { 1: (d) => ({ ...(d as object), events: [] }) }, 2);
    expect(r.ok).toBe(true);
  });
});

describe('backups and scenarios / disabled events', () => {
  const withExtras = () => {
    const d = datasetA();
    d.scenarios = [
      { id: 'no-car', name: 'Sans voiture', remove: ['car'], changes: [] },
      { id: 'dearer', name: 'Plus cher', remove: [], changes: [{ itemId: 'rent', amount: 90000 }] },
    ];
    d.events = [
      { id: 'e', name: 'E', date: '2027-03-01', activates: [], stops: ['rent'], enabled: false },
    ];
    return d;
  };
  it('round-trips scenarios and a disabled event through a backup and the repository', async () => {
    const data = withExtras();
    const repo = new BudgetRepository(new BrowserStorage('t:', memory()));
    const r = await restoreBackup(createBackup(data, '2026-11-20'), repo);
    expect(r.ok).toBe(true);
    const loaded = await repo.load();
    expect(loaded).toEqual({ status: 'ok', data });
    if (loaded.status === 'ok') {
      expect(loaded.data.scenarios.map((s) => s.id)).toEqual(['no-car', 'dearer']);
      expect(loaded.data.events[0]!.enabled).toBe(false);
    }
  });
  it('an old backup without scenarios (and without enabled) restores, with no scenarios', async () => {
    const old = datasetA() as unknown as Record<string, unknown>;
    delete old.scenarios;
    const text = JSON.stringify({
      app: 'gigi',
      schemaVersion: 1,
      exportedOn: '2026-01-01',
      data: old,
    });
    const inspected = inspectBackup(text);
    expect(inspected.ok).toBe(true);
    const repo = new BudgetRepository(new BrowserStorage('t:', memory()));
    expect((await restoreBackup(text, repo)).ok).toBe(true);
    const loaded = await repo.load();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.data.scenarios).toEqual([]);
      expect(loaded.data.events.every((e) => e.enabled === undefined)).toBe(true);
    }
  });
  it('a document stored before scenarios existed loads with an empty list', async () => {
    const b = memory();
    const old = datasetA() as unknown as Record<string, unknown>;
    delete old.scenarios;
    b.setItem('t:budget', JSON.stringify({ schemaVersion: 1, data: old }));
    const loaded = await new BudgetRepository(new BrowserStorage('t:', b)).load();
    expect(loaded.status === 'ok' && loaded.data.scenarios).toEqual([]);
  });
  it('rejects a backup whose scenario points at an unknown item', () => {
    const d = withExtras();
    d.scenarios[0]!.remove = ['ghost'];
    const r = inspectBackup(createBackup(d, '2026-11-20'));
    expect(r.ok).toBe(false);
  });
});
