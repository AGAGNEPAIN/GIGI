import { describe, expect, it } from 'vitest';
import {
  applyScenario,
  compareScenarios,
  curve,
  lowPoint,
  type Scenario,
} from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import {
  buildScenario,
  compareCurves,
  formLowPoint,
  periodKey,
  removeChange,
  scenarioCards,
  scenarioFormValues,
  scenarioParts,
  setChange,
  toggleRemove,
  validateScenarioForm,
} from '../../../../src/ui/screens/transfer-settings/scenarios/scenario-model';

const data = fictionalBudget();
const noCar: Scenario = {
  id: 'no-car',
  name: 'Sans voiture',
  remove: ['car', 'fuel'],
  changes: [],
};
const dearer: Scenario = {
  id: 'dear',
  name: 'Loyer plus cher',
  remove: [],
  changes: [{ itemId: 'rent', amount: 95000, effectiveFrom: '2027-03-01' }],
};

describe('scenarioCards', () => {
  const cards = scenarioCards(data, [noCar, dearer]);
  it('puts the current budget first, then each scenario in order', () => {
    expect(cards.map((c) => c.id)).toEqual(['current', 'no-car', 'dear']);
    expect(cards[0]!.name).toBeUndefined();
    expect(cards[1]!.name).toBe('Sans voiture');
  });
  it('uses the engine for every low point', () => {
    const base = lowPoint(curve(data, 12)).balance;
    expect(cards[0]!.lowPoint).toBe(base);
    const engine = compareScenarios(data, [noCar, dearer], 12);
    expect(cards[1]!.lowPoint).toBe(engine[0]!.lowPoint!.balance);
    expect(cards[2]!.lowPoint).toBe(engine[1]!.lowPoint!.balance);
  });
  it('shows a scenario that removes spending above the current budget, and a dearer rent below it', () => {
    expect(cards[1]!.lowPoint!).toBeGreaterThan(cards[0]!.lowPoint!);
    expect(cards[2]!.lowPoint!).toBeLessThan(cards[0]!.lowPoint!);
  });
  it('has only the current budget when there is no scenario', () => {
    expect(scenarioCards(data, []).map((c) => c.id)).toEqual(['current']);
  });
  it('has no low point without a balance (nothing to project from)', () => {
    const none = scenarioCards({ ...data, checkpoints: [] }, [noCar]);
    expect(none.map((c) => c.lowPoint)).toEqual([undefined, undefined]);
  });
  it('does not change the budget', () => {
    const before = JSON.stringify(data);
    scenarioCards(data, [noCar, dearer]);
    expect(JSON.stringify(data)).toBe(before);
  });
});

describe('compareCurves', () => {
  it('gives both curves sampled at the same dates', () => {
    const c = compareCurves(data, noCar);
    expect(c.base).toHaveLength(13); // the first day, then the end of each of the 12 months
    expect(c.variant).toHaveLength(c.base.length);
    expect(c.variant.at(-1)!).toBeGreaterThan(c.base.at(-1)!);
  });
});

describe('scenarioParts', () => {
  it('says what is removed and what changes, skipping items that no longer exist', () => {
    expect(scenarioParts(noCar, data.items)).toEqual([
      { kind: 'remove', names: ['Assurance auto', 'Carburant'] },
    ]);
    expect(scenarioParts(dearer, data.items)).toEqual([
      { kind: 'change', label: 'Loyer ou crédit', amount: 95000, from: '2027-03-01' },
    ]);
    expect(
      scenarioParts(
        { ...noCar, remove: ['gone'], changes: [{ itemId: 'gone', amount: 1 }] },
        data.items,
      ),
    ).toEqual([]);
  });
});

describe('form', () => {
  it('opens empty, from a scenario, or pre-filled from the address', () => {
    expect(scenarioFormValues(undefined)).toEqual({ name: '', remove: [], changes: [] });
    expect(scenarioFormValues(undefined, { name: 'Sans voiture', remove: 'car,fuel' })).toEqual({
      name: 'Sans voiture',
      remove: ['car', 'fuel'],
      changes: [],
    });
    const f = scenarioFormValues(dearer);
    f.changes[0]!.amount = 1;
    expect(dearer.changes[0]!.amount).toBe(95000); // a copy: editing never touches the stored scenario
  });
  it('removing an item drops its change, and changing a removed item brings it back', () => {
    let f = setChange(scenarioFormValues(undefined), { itemId: 'rent', amount: 1 });
    f = toggleRemove(f, 'rent', true);
    expect(f.remove).toEqual(['rent']);
    expect(f.changes).toEqual([]);
    f = setChange(f, { itemId: 'rent', amount: 2 });
    expect(f.remove).toEqual([]);
    expect(f.changes).toEqual([{ itemId: 'rent', amount: 2 }]);
  });
  it('one change per item: a new one replaces the old', () => {
    let f = setChange(scenarioFormValues(undefined), { itemId: 'rent', amount: 1 });
    f = setChange(f, { itemId: 'rent', amount: 5 });
    expect(f.changes).toEqual([{ itemId: 'rent', amount: 5 }]);
    expect(removeChange(f, 'rent').changes).toEqual([]);
    expect(toggleRemove(toggleRemove(f, 'car', true), 'car', false).remove).toEqual([]);
  });
  it('needs a name and something that changes', () => {
    expect(validateScenarioForm(scenarioFormValues(undefined))).toEqual(['name', 'empty']);
    expect(validateScenarioForm({ name: 'x', remove: ['car'], changes: [] })).toEqual([]);
    expect(validateScenarioForm({ name: ' ', remove: ['car'], changes: [] })).toEqual(['name']);
  });
  it('builds a scenario with a fresh id, dropping items that no longer exist', () => {
    const s = buildScenario(
      { name: ' Sans voiture ', remove: ['car', 'gone'], changes: [{ itemId: 'gone', amount: 1 }] },
      undefined,
      ['car'],
      ['sans-voiture'],
    );
    expect(s).toEqual({ id: 'sans-voiture-2', name: 'Sans voiture', remove: ['car'], changes: [] });
    expect(buildScenario({ name: 'x', remove: [], changes: [] }, s, [], []).id).toBe(
      'sans-voiture-2',
    );
  });
  it('shows the low point of the scenario being edited, as the engine computes it', () => {
    const f = scenarioFormValues(noCar);
    expect(formLowPoint(data, f)).toBe(compareScenarios(data, [noCar], 12)[0]!.lowPoint!.balance);
    expect(formLowPoint(data, scenarioFormValues(undefined))).toBe(
      lowPoint(curve(data, 12)).balance,
    );
    expect(formLowPoint({ ...data, checkpoints: [] }, f)).toBeUndefined();
  });
  it('a scenario never changes the stored budget', () => {
    const before = JSON.stringify(data);
    applyScenario(data, noCar);
    expect(JSON.stringify(data)).toBe(before);
  });
  it('names the period of an item', () => {
    expect(
      ['monthly', 'quarterly', 'yearly', 'every-n-months', 'one-off'].map((p) =>
        periodKey(p as never),
      ),
    ).toEqual(['monthly', 'quarterly', 'yearly', 'every', 'once']);
  });
});
