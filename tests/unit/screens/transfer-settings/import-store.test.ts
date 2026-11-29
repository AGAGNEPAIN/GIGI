import { beforeEach, describe, expect, it } from 'vitest';
import { validateBudgetData, type BudgetData, type Item } from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import type { App } from '../../../../src/ui/app/app.svelte';
import type { Draft } from '../../../../src/storage/repository';
import { demoImportCsv } from '../../../../src/ui/screens/transfer-settings/demo-files';
import { sourceFromCsv } from '../../../../src/ui/screens/transfer-settings/import/import-model';
import {
  commitImport,
  wizard,
} from '../../../../src/ui/screens/transfer-settings/import/import-store.svelte';

class FakeApp {
  draft?: Draft;
  constructor(public data?: BudgetData) {}
  async update(change: (d: BudgetData) => BudgetData) {
    if (!this.data) throw new Error('No budget');
    const next = change(structuredClone(this.data));
    const issues = validateBudgetData(next);
    if (issues.length > 0) throw new Error(issues.join());
    this.data = next;
  }
  async saveDraft(d: Draft) {
    this.draft = d;
  }
}
const asApp = (a: FakeApp) => a as unknown as App;

beforeEach(() => {
  wizard.reset();
  wizard.setSource(sourceFromCsv('budget-2026.csv', demoImportCsv())!);
});

describe('import wizard', () => {
  it('recognises the columns and the header of the sample file', () => {
    expect(wizard.hasHeader).toBe(true);
    expect(wizard.mapping).toEqual({ label: 0, amount: 1, month: 2 });
    expect(wizard.basis).toBe('headers');
  });
  it('re-detects the columns when the first row is declared to be data, and clears the analysis', () => {
    expect(wizard.analyze(2)).toBe(true);
    expect(wizard.report?.items).toHaveLength(11);
    wizard.setHasHeader(false);
    expect(wizard.report).toBeUndefined();
    expect(wizard.basis).toBe('content');
  });
  it('refuses to analyse an incomplete mapping', () => {
    wizard.setColumn('amount', undefined);
    expect(wizard.analyze(2)).toBe(false);
    expect(wizard.report).toBeUndefined();
  });
  it('analyses with the real file lines so anomalies point at the right row', () => {
    wizard.analyze(2);
    const dup = wizard.report!.anomalies.find((a) => a.kind === 'duplicate')!;
    expect(dup.row).toBe(12); // header on line 1, "Internet" repeated on line 12
  });
  it('forgets everything on reset', () => {
    wizard.analyze(2);
    wizard.reset();
    expect(wizard.source).toBeUndefined();
    expect(wizard.report).toBeUndefined();
  });
});

describe('commitImport', () => {
  it('keeps the items in the onboarding draft when there is no budget yet', async () => {
    wizard.analyze(2);
    const app = new FakeApp();
    const r = await commitImport(asApp(app), '2026-11-28');
    expect(r.count).toBe(11);
    expect(app.draft?.step).toBe('import');
    const state = app.draft!.state as { items: Item[]; needsDay: string[] };
    expect(state.items).toHaveLength(11);
    expect(state.needsDay).toEqual(state.items.map((p) => p.id));
    expect(state.items.every((p) => p.versions[0]!.amount > 0)).toBe(true);
    expect(state.items[0]!.start).toBe('2026-11-01');
  });
  it('adds the items to an existing budget without touching what is there', async () => {
    wizard.analyze(2);
    const base = fictionalBudget();
    const app = new FakeApp(base);
    const r = await commitImport(asApp(app), '2026-11-28');
    expect(app.data!.items).toHaveLength(base.items.length + 11);
    expect(app.data!.items.slice(0, base.items.length)).toEqual(base.items);
    expect(r.firstId).toBe('imported-1');
    expect(validateBudgetData(app.data!)).toEqual([]);
  });
  it('importing twice never duplicates the items', async () => {
    wizard.analyze(2);
    const app = new FakeApp(fictionalBudget());
    await commitImport(asApp(app), '2026-11-28');
    await commitImport(asApp(app), '2026-11-28');
    expect(app.data!.items).toHaveLength(fictionalBudget().items.length + 11);
    expect(new Set(app.data!.items.map((p) => p.id)).size).toBe(app.data!.items.length);
  });
  it('opens the item the anomaly points at when asked to fix', async () => {
    wizard.analyze(2);
    const app = new FakeApp(fictionalBudget());
    const r = await commitImport(asApp(app), '2026-11-28', 1);
    expect(r.firstId).toBe('imported-2');
  });
  it('does nothing without an analysis', async () => {
    const app = new FakeApp(fictionalBudget());
    expect(await commitImport(asApp(app), '2026-11-28')).toEqual({ count: 0 });
    expect(app.data).toEqual(fictionalBudget());
  });
});
