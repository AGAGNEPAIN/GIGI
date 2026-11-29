import { beforeEach, describe, expect, it } from 'vitest';
import {
  validateBudgetData,
  type BudgetData,
  type Income,
  type Item,
} from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { DEFAULT_SETTINGS, type Draft } from '../../../../src/storage/repository';
import type { App } from '../../../../src/ui/app/app.svelte';
import { frenchKeys, registerMessages } from '../../../../src/ui/i18n/index.svelte';
import { demoImportCsv } from '../../../../src/ui/screens/transfer-settings/demo-files';
import {
  NoItemsError,
  buildEvent,
  eventFormValues,
  isRealDay,
  setEventEnabled,
} from '../../../../src/ui/screens/transfer-settings/events/event-model';
import { readExtras } from '../../../../src/ui/screens/transfer-settings/extras';
import {
  budgetDuplicates,
  describeAnomaly,
  sourceFromCsv,
} from '../../../../src/ui/screens/transfer-settings/import/import-model';
import {
  commitImport,
  wizard,
} from '../../../../src/ui/screens/transfer-settings/import/import-store.svelte';
import {
  moveStart,
  nextVersions,
} from '../../../../src/ui/screens/transfer-settings/incomes/income-model';
import { transferSettingsFr } from '../../../../src/ui/screens/transfer-settings/messages';
import { pruneExtras } from '../../../../src/ui/screens/transfer-settings/restore/restore-model';
import { buildScenario } from '../../../../src/ui/screens/transfer-settings/scenarios/scenario-model';

const TODAY = '2026-11-28';
registerMessages('fr', transferSettingsFr);

describe('re-enabling a parked event (review 2)', () => {
  const base = fictionalBudget();
  const itemId = base.items[0]!.id;
  const parkedEvent = {
    id: 'trip',
    name: 'Trip',
    date: '2027-01-01',
    activates: [itemId, 'deleted-item'],
    stops: [],
  };
  it('drops the item ids that no longer exist, so the engine accepts the budget', () => {
    const r = setEventEnabled(base, [parkedEvent], 'trip', true);
    expect(r.refused).toBeUndefined();
    expect(r.data.events.find((e) => e.id === 'trip')?.activates).toEqual([itemId]);
    expect(r.parked).toEqual([]);
    expect(validateBudgetData(r.data)).toEqual([]);
  });
  it('refuses an event left with no item and leaves both lists as they were', () => {
    const e = { ...parkedEvent, activates: ['gone'], stops: ['gone-too'] };
    const r = setEventEnabled(base, [e], 'trip', true);
    expect(r.refused).toBe('no-items');
    expect(r.data).toBe(base);
    expect(r.parked).toEqual([e]);
  });
  it('never leaves an event in both lists, even when it is already in the budget', () => {
    const withEvent = { ...base, events: [{ ...parkedEvent, activates: [itemId] }] };
    const r = setEventEnabled(withEvent, [parkedEvent], 'trip', true);
    expect(r.data.events.filter((e) => e.id === 'trip')).toHaveLength(1);
    expect(r.parked).toEqual([]);
    const off = setEventEnabled(withEvent, [parkedEvent], 'trip', false);
    expect(off.parked.filter((e) => e.id === 'trip')).toHaveLength(1);
  });
  it('buildEvent refuses to build an event with no existing item', () => {
    const f = { ...eventFormValues(undefined, TODAY), name: 'X', activates: ['gone'], stops: [] };
    expect(() => buildEvent(f, undefined, ['rent'], [])).toThrow(NoItemsError);
  });
});

describe('dates from the address (review 8)', () => {
  it('accepts real days only', () => {
    expect(isRealDay('2026-02-28')).toBe(true);
    expect(isRealDay('2026-13-45')).toBe(false);
    expect(isRealDay('2026-02-30')).toBe(false);
    expect(isRealDay('hello')).toBe(false);
    expect(isRealDay(undefined)).toBe(false);
  });
  it('falls back to today / no end for an impossible date in the query', () => {
    const v = eventFormValues(undefined, TODAY, { date: '2026-13-45', end: '2026-02-30' });
    expect(v.date).toBe(TODAY);
    expect(v.end).toBeUndefined();
  });
});

describe('income versions (review 6)', () => {
  const income: Income = {
    id: 'salary',
    label: 'Salaire',
    type: 'base',
    periodicity: 'monthly',
    dayOfMonth: 28,
    start: '2024-01-01',
    versions: [
      { effectiveFrom: '2024-01-01', amount: 100 },
      { effectiveFrom: '2026-06-01', amount: 200 },
      { effectiveFrom: '2027-03-01', amount: 300 },
    ],
  };
  it('keeps a planned raise dated after the edited month', () => {
    const v = nextVersions(income, '2024-01-01', 250, TODAY);
    expect(v).toEqual([
      { effectiveFrom: '2024-01-01', amount: 100 },
      { effectiveFrom: '2026-06-01', amount: 200 },
      { effectiveFrom: '2026-11-01', amount: 250 },
      { effectiveFrom: '2027-03-01', amount: 300 },
    ]);
  });
  it('replaces the later versions only when asked to', () => {
    const v = nextVersions(income, '2024-01-01', 250, TODAY, true);
    expect(v.at(-1)).toEqual({ effectiveFrom: '2026-11-01', amount: 250 });
    expect(v).toHaveLength(3);
  });
  it('re-sorts and de-duplicates when the start moves', () => {
    const v = moveStart(income.versions, '2026-06-01');
    expect(v).toEqual([
      { effectiveFrom: '2026-06-01', amount: 200 },
      { effectiveFrom: '2027-03-01', amount: 300 },
    ]);
    const unsorted = moveStart([...income.versions].reverse(), '2023-01-01');
    expect(unsorted.map((x) => x.effectiveFrom)).toEqual([
      '2023-01-01',
      '2026-06-01',
      '2027-03-01',
    ]);
    const later = moveStart(income.versions, '2026-09-15');
    expect(later[0]).toEqual({ effectiveFrom: '2026-09-15', amount: 200 });
    expect(later).toHaveLength(2);
  });
  it('never gives two versions the same day', () => {
    const v = moveStart(income.versions, '2027-03-01');
    expect(new Set(v.map((x) => x.effectiveFrom)).size).toBe(v.length);
  });
});

describe('extras and scenarios (review 7)', () => {
  it('a scenario named "Current" does not get the reserved id', () => {
    const f = { name: 'Current', remove: ['rent'], changes: [] };
    expect(buildScenario(f, undefined, ['rent'], []).id).toBe('current-2');
  });
  it('drops malformed scenarios and events instead of throwing', () => {
    const good = { id: 'a', name: 'A', remove: [], changes: [{ itemId: 'rent', amount: 1 }] };
    const settings = {
      ...DEFAULT_SETTINGS,
      scenarios: [good, { id: 'b', name: 'B' }, null, 3, { ...good, id: 'current' }, 'x'],
      disabledEvents: [{ id: 'e', name: 'E' }, 7],
    } as never;
    expect(readExtras(settings)).toEqual({ scenarios: [good], disabledEvents: [] });
  });
});

describe('restore prunes extras (review 9)', () => {
  const data = fictionalBudget();
  const known = data.items[0]!.id;
  const extras = {
    scenarios: [
      { id: 'ok', name: 'ok', remove: [known], changes: [] },
      { id: 'bad', name: 'bad', remove: ['gone'], changes: [] },
      { id: 'bad2', name: 'bad2', remove: [], changes: [{ itemId: 'gone', amount: 1 }] },
    ],
    disabledEvents: [
      { id: 'e1', name: 'e1', date: '2027-01-01', activates: [known], stops: [] },
      { id: 'e2', name: 'e2', date: '2027-01-01', activates: [], stops: ['gone'] },
    ],
  };
  it('keeps what points at items of the restored budget and drops the rest', () => {
    const r = pruneExtras(extras, data);
    expect(r.scenarios.map((s) => s.id)).toEqual(['ok']);
    expect(r.disabledEvents.map((e) => e.id)).toEqual(['e1']);
  });
  it('returns the same object when nothing goes', () => {
    const clean = {
      scenarios: [extras.scenarios[0]!],
      disabledEvents: [extras.disabledEvents[0]!],
    };
    expect(pruneExtras(clean, data)).toBe(clean);
  });
});

describe('messages (review 8)', () => {
  it('has the names and notes moved out of the components', () => {
    const keys = frenchKeys();
    for (const k of [
      'settings.currencyName.EUR',
      'settings.languageName.fr',
      'import.columns.roleValue',
      'import.done.dayNote',
      'import.anomaly.inBudget.badge',
      'restore.file.notIncluded',
      'settings.backup.notIncluded',
      'events.refused',
    ])
      expect(keys).toContain(`transferSettings.${k}`);
  });
});

// ---- import (review 3 and 4)

class FakeApp {
  draft?: Draft;
  constructor(public data?: BudgetData) {}
  get hasBudget() {
    return this.data !== undefined;
  }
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
  wizard.analyze(2);
});

describe('import into an existing budget', () => {
  it('gives every imported item an explicit day 1', async () => {
    const app = new FakeApp(fictionalBudget());
    await commitImport(asApp(app), TODAY);
    const imported = app.data!.items.filter((p) => p.id.startsWith('imported-'));
    expect(imported).toHaveLength(11);
    expect(imported.every((p) => p.dayOfMonth === 1)).toBe(true);
  });
  it('a re-import does not overwrite an item the user edited, nor add it back', async () => {
    const app = new FakeApp(fictionalBudget());
    await commitImport(asApp(app), TODAY);
    const edited = app.data!.items.find((p) => p.id === 'imported-1')!;
    const label = edited.label;
    app.data = {
      ...app.data!,
      items: app.data!.items.map((p) =>
        p.id === 'imported-1' ? { ...p, dayOfMonth: 15, category: 'mine' } : p,
      ),
    };
    await commitImport(asApp(app), TODAY);
    const same = app.data!.items.filter((p) => p.label === label);
    expect(same).toHaveLength(1);
    expect(same[0]).toMatchObject({ id: 'imported-1', dayOfMonth: 15, category: 'mine' });
    expect(app.data!.items).toHaveLength(fictionalBudget().items.length + 11);
  });
  it('a re-import does not bring back an imported item the user deleted', async () => {
    const app = new FakeApp(fictionalBudget());
    await commitImport(asApp(app), TODAY);
    const gone = app.data!.items.find((p) => p.id === 'imported-2')!;
    app.data = { ...app.data!, items: app.data!.items.filter((p) => p.id !== 'imported-2') };
    await commitImport(asApp(app), TODAY);
    expect(app.data!.items.some((p) => p.label === gone.label)).toBe(false);
    expect(app.data!.items).toHaveLength(fictionalBudget().items.length + 10);
  });
  it('flags proposed items that the budget already holds, but not the ones this import stored', async () => {
    const app = new FakeApp(fictionalBudget());
    const report = wizard.report!;
    const first = report.items[0]!;
    const twin: Item = {
      ...fictionalBudget().items[0]!,
      id: 'twin',
      label: ` ${first.label.toUpperCase()} `,
      versions: [{ effectiveFrom: '2020-01-01', amount: Math.abs(first.amount) }],
      start: '2020-01-01',
    };
    app.data = { ...app.data!, items: [...app.data!.items, twin] };
    const found = budgetDuplicates(report.items, app.data.items, TODAY);
    expect(found.map((a) => a.label)).toContain(first.label);
    expect(describeAnomaly(found[0]!, String).kind).toBe('in-budget');
    await commitImport(asApp(app), TODAY);
    const committed = wizard.committed.map((c) => c.id);
    const again = budgetDuplicates(report.items, app.data.items, TODAY, committed);
    expect(again.map((a) => a.label)).toEqual(found.map((a) => a.label));
    expect(budgetDuplicates(report.items, [], TODAY)).toEqual([]);
  });
});

describe('import at first launch keeps the onboarding answers', () => {
  it('adds items and needsDay to an existing draft state and keeps its step', async () => {
    const app = new FakeApp();
    app.draft = { step: 'income', state: { currency: 'EUR', items: [], other: 1 } };
    await commitImport(asApp(app), TODAY);
    expect(app.draft.step).toBe('income');
    const s = app.draft.state as Record<string, unknown>;
    expect(s.currency).toBe('EUR');
    expect(s.other).toBe(1);
    expect((s.items as Item[]).length).toBe(11);
    expect((s.needsDay as string[]).length).toBe(11);
  });
  it('uses the "import" step when there was no draft, or an import draft', async () => {
    const app = new FakeApp();
    await commitImport(asApp(app), TODAY);
    expect(app.draft!.step).toBe('import');
    app.draft = { step: 'import', state: 'garbage' };
    await commitImport(asApp(app), TODAY);
    expect(app.draft.step).toBe('import');
    expect(Object.keys(app.draft.state as object).sort()).toEqual(['items', 'needsDay']);
  });
});
