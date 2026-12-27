import { describe, expect, it } from 'vitest';
import { applyScenario, type Scenario } from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import {
  buildScenario,
  formLiving,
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
const TODAY = '2026-11-28';
const noCar: Scenario = {
  id: 'no-car',
  name: 'Sans voiture',
  remove: ['car'],
  changes: [],
};
const dearer: Scenario = {
  id: 'dear',
  name: 'Loyer plus cher',
  remove: [],
  changes: [{ itemId: 'rent', amount: 95000, effectiveFrom: '2027-03-01' }],
};

describe('scenarioCards', () => {
  const cards = scenarioCards(data, [noCar, dearer], TODAY);
  it('puts the current budget first, then each scenario in order', () => {
    expect(cards.map((c) => c.id)).toEqual(['current', 'no-car', 'dear']);
    expect(cards[0]!.name).toBeUndefined();
    expect(cards[1]!.name).toBe('Sans voiture');
  });
  it('gives what a usual month leaves to live on, like the home screen', () => {
    expect(cards.map((c) => c.living)).toEqual([141500, 145500, 126500]);
  });
  it('has only the current budget when there is no scenario', () => {
    expect(scenarioCards(data, [], TODAY).map((c) => c.id)).toEqual(['current']);
  });
  it('has no figure without a balance or an income', () => {
    for (const empty of [{ checkpoints: [] }, { incomes: [] }]) {
      const none = scenarioCards({ ...data, ...empty }, [noCar], TODAY);
      expect(none.map((c) => c.living)).toEqual([undefined, undefined]);
    }
  });
  it('does not change the budget', () => {
    const before = JSON.stringify(data);
    scenarioCards(data, [noCar, dearer], TODAY);
    expect(JSON.stringify(data)).toBe(before);
  });
});

describe('scenarioParts', () => {
  it('says what is removed and what changes, skipping items that no longer exist', () => {
    expect(scenarioParts(noCar, data.items)).toEqual([
      { kind: 'remove', names: ['Assurance auto'] },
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

describe('variable items of older budgets', () => {
  it('are not named in a scenario', () => {
    expect(scenarioParts({ ...noCar, remove: ['car', 'fuel'] }, data.items)).toEqual([
      { kind: 'remove', names: ['Assurance auto'] },
    ]);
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
  it('shows what the scenario being edited leaves to live on', () => {
    expect(formLiving(data, scenarioFormValues(noCar), TODAY)).toBe(145500);
    expect(formLiving(data, scenarioFormValues(undefined), TODAY)).toBe(141500);
    expect(
      formLiving({ ...data, checkpoints: [] }, scenarioFormValues(noCar), TODAY),
    ).toBeUndefined();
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
