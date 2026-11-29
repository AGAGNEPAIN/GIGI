import { describe, expect, it } from 'vitest';
import { closeMonth } from '../../../src/engine';
import { BrowserStorage } from '../../../src/storage/browser-storage';
import { BudgetRepository, InvalidDataError } from '../../../src/storage/repository';
import { migrate } from '../../../src/storage/schema';
import { datasetA } from '../engine/fixtures';

function memory(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'> {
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
}
const repo = (backend = memory()) => new BudgetRepository(new BrowserStorage('t:', backend));

describe('BudgetRepository', () => {
  it('first launch: nothing stored', async () => {
    const r = repo();
    expect(await r.hasBudget()).toBe(false);
    expect(await r.load()).toEqual({ status: 'empty' });
  });
  it('saves and loads the budget unchanged, closed months included', async () => {
    const r = repo();
    const d = closeMonth(datasetA(), '2026-11');
    await r.save(d);
    expect(await r.hasBudget()).toBe(true);
    expect(await r.load()).toEqual({ status: 'ok', data: d });
  });
  it('refuses to save invalid data and keeps the previous budget', async () => {
    const r = repo();
    await r.save(datasetA());
    const bad = datasetA();
    bad.checkpoints[0]!.amount = 1.5;
    await expect(r.save(bad)).rejects.toBeInstanceOf(InvalidDataError);
    expect((await r.load()).status).toBe('ok');
    expect(await r.load()).toEqual({ status: 'ok', data: datasetA() });
  });
  it('reports a newer schema version as incompatible, without modifying it', async () => {
    const backend = memory();
    backend.setItem('t:budget', JSON.stringify({ schemaVersion: 5, data: {} }));
    const r = repo(backend);
    expect(await r.load()).toEqual({ status: 'incompatible', version: 5 });
    expect(backend.getItem('t:budget')).toBe(JSON.stringify({ schemaVersion: 5, data: {} }));
  });
  it('reports a corrupt document', async () => {
    const backend = memory();
    backend.setItem('t:budget', JSON.stringify({ schemaVersion: 1, data: { nope: true } }));
    const r = await repo(backend).load();
    expect(r.status).toBe('corrupt');
  });
  it('draft and settings are stored apart, and clearAll removes everything', async () => {
    const r = repo();
    await r.saveDraft({ step: 'income', state: { x: 1 } });
    await r.saveSettings({
      ...(await r.loadSettings()),
      language: 'en',
      lastBackupDay: '2026-11-20',
    });
    await r.save(datasetA());
    expect(await r.loadDraft()).toEqual({ step: 'income', state: { x: 1 } });
    expect((await r.loadSettings()).language).toBe('en');
    await r.clearDraft();
    expect(await r.loadDraft()).toBeUndefined();
    await r.clearAll();
    expect(await r.hasBudget()).toBe(false);
    expect((await r.loadSettings()).language).toBe('fr');
  });
});

describe('schema migrations', () => {
  const steps = {
    1: (d: unknown) => ({ ...(d as object), two: true }),
    2: (d: unknown) => ({ ...(d as object), three: true }),
  };
  it('applies each step in order up to the target version', () => {
    expect(migrate(1, { a: 1 }, steps, 3)).toEqual({
      ok: true,
      data: { a: 1, two: true, three: true },
    });
    expect(migrate(2, { a: 1 }, steps, 3)).toEqual({ ok: true, data: { a: 1, three: true } });
    expect(migrate(3, { a: 1 }, steps, 3)).toEqual({ ok: true, data: { a: 1 } });
  });
  it('does not mutate its input', () => {
    const input = { a: 1 };
    migrate(1, input, steps, 3);
    expect(input).toEqual({ a: 1 });
  });
  it('rejects newer, invalid and unmigratable versions', () => {
    expect(migrate(4, {}, steps, 3)).toMatchObject({ ok: false, reason: 'newer-version' });
    expect(migrate('x', {}, steps, 3)).toMatchObject({ ok: false, reason: 'invalid-version' });
    expect(migrate(0, {}, steps, 3)).toMatchObject({ ok: false, reason: 'invalid-version' });
    expect(migrate(1, {}, {}, 3)).toMatchObject({
      ok: false,
      reason: 'missing-migration',
      version: 1,
    });
  });
  it('loads an old stored document through the migrations', async () => {
    const backend = memory();
    const old = datasetA() as unknown as Record<string, unknown>;
    delete old.actuals;
    backend.setItem('t:budget', JSON.stringify({ schemaVersion: 1, data: old }));
    const r = new BudgetRepository(
      new BrowserStorage('t:', backend),
      { 1: (d) => ({ ...(d as object), actuals: [] }) },
      2,
    );
    const loaded = await r.load();
    expect(loaded.status).toBe('ok');
  });
});
