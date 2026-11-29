import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { effectiveItems, validateBudgetData, type BudgetEvent } from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import {
  buildEvent,
  eventFormValues,
  eventRows,
  eventWhen,
  itemChoices,
  linkedCount,
  namesOf,
  selectedFor,
  setEventEnabled,
  toggleItem,
  validateEventForm,
} from '../../../../src/ui/screens/transfer-settings/events/event-model';
import { transferSettingsSeed } from '../../../../src/ui/screens/transfer-settings/seeds';
import { readExtras } from '../../../../src/ui/screens/transfer-settings/extras';
import { DEFAULT_SETTINGS } from '../../../../src/storage/repository';

const TODAY = '2026-11-28';
const seed = transferSettingsSeed();
const parked = readExtras({ ...DEFAULT_SETTINGS, ...seed.settings }).disabledEvents;

describe('eventWhen', () => {
  it('has no end: "from" the date', () => {
    expect(eventWhen({ date: '2027-03-01' }, TODAY)).toEqual({ kind: 'from', date: '2027-03-01' });
  });
  it('starts and ends in the same month: that month', () => {
    expect(eventWhen({ date: '2027-07-01', end: '2027-07-31' }, TODAY)).toEqual({
      kind: 'during',
      month: '2027-07',
    });
  });
  it('already started and ending later: "until" the end month', () => {
    expect(eventWhen({ date: '2026-09-01', end: '2027-06-30' }, TODAY)).toEqual({
      kind: 'until',
      month: '2027-06',
    });
  });
  it('not started and ending later: a range', () => {
    expect(eventWhen({ date: '2027-02-01', end: '2027-06-30' }, TODAY)).toEqual({
      kind: 'range',
      from: '2027-02-01',
      to: '2027-06-30',
    });
  });
});

describe('eventRows', () => {
  const rows = eventRows(seed.data, parked, TODAY);
  it('lists switched-on and switched-off events together by date, with how many items they link', () => {
    expect(rows.map((r) => [r.name, r.enabled, r.linked])).toEqual([
      ['Garde d’enfant', true, 2],
      ['Déménagement', true, 2],
      ['Voyage d’été', false, 3],
    ]);
  });
  it('counts an item once even if it is both activated and stopped', () => {
    expect(linkedCount({ activates: ['a', 'b'], stops: ['b'] })).toBe(2);
  });
});

describe('setEventEnabled', () => {
  it('parks an event when switched off and puts it back unchanged when switched on', () => {
    const off = setEventEnabled(seed.data, [], 'moving', false);
    expect(off.data.events.map((e) => e.id)).toEqual(['childcare-event']);
    expect(off.parked.map((e) => e.id)).toEqual(['moving']);
    const on = setEventEnabled(off.data, off.parked, 'moving', true);
    expect(on.parked).toEqual([]);
    expect(on.data.events.find((e) => e.id === 'moving')).toEqual(seed.data.events[0]);
  });
  it('really switches the engine effect: a stopped item ends the day before the event', () => {
    const withEvent = effectiveItems(seed.data).find((p) => p.id === 'rent')!;
    expect(withEvent.end).toBe('2027-02-28');
    const off = setEventEnabled(seed.data, [], 'moving', false).data;
    expect(effectiveItems(off).find((p) => p.id === 'rent')!.end).toBeUndefined();
  });
  it('ignores an unknown id', () => {
    const r = setEventEnabled(seed.data, parked, 'nope', true);
    expect(r.data).toBe(seed.data);
    expect(r.parked).toBe(parked);
  });
  it('property: switching off then on keeps the same set of events', () => {
    fc.assert(
      fc.property(fc.constantFrom('moving', 'childcare-event'), (id) => {
        const off = setEventEnabled(seed.data, parked, id, false);
        const on = setEventEnabled(off.data, off.parked, id, true);
        expect(on.data.events.map((e) => e.id).sort()).toEqual(
          seed.data.events.map((e) => e.id).sort(),
        );
        expect(on.parked).toEqual(parked);
      }),
    );
  });
});

describe('form', () => {
  it('opens a new event empty, or pre-filled from the address', () => {
    expect(eventFormValues(undefined, TODAY)).toEqual({
      name: '',
      mode: 'activate',
      date: TODAY,
      end: undefined,
      activates: [],
      stops: [],
    });
    expect(
      eventFormValues(undefined, TODAY, {
        name: 'Déménagement',
        date: '2027-03-01',
        mode: 'stop',
        items: 'rent,power',
      }),
    ).toMatchObject({
      name: 'Déménagement',
      mode: 'stop',
      date: '2027-03-01',
      stops: ['rent', 'power'],
      activates: [],
    });
  });
  it('ignores a malformed date in the address', () => {
    expect(eventFormValues(undefined, TODAY, { date: 'soon' }).date).toBe(TODAY);
  });
  it('shows the mode of an existing event: stop only when it only stops', () => {
    expect(
      eventFormValues({ id: 'a', name: 'a', date: TODAY, activates: [], stops: ['x'] }, TODAY).mode,
    ).toBe('stop');
    expect(
      eventFormValues({ id: 'a', name: 'a', date: TODAY, activates: ['y'], stops: ['x'] }, TODAY)
        .mode,
    ).toBe('activate');
  });
  it('ticks items in the list of the current mode, never in both lists', () => {
    let f = eventFormValues(undefined, TODAY);
    f = toggleItem(f, 'rent', true);
    expect(selectedFor(f)).toEqual(['rent']);
    f = { ...f, mode: 'stop' };
    f = toggleItem(f, 'rent', true);
    expect(f.stops).toEqual(['rent']);
    expect(f.activates).toEqual([]);
    f = toggleItem(f, 'rent', false);
    expect(f.stops).toEqual([]);
  });
  it('keeps what the other mode holds when editing', () => {
    const f = eventFormValues(
      { id: 'a', name: 'a', date: TODAY, activates: ['y'], stops: ['x'] },
      TODAY,
    );
    const g = toggleItem({ ...f, mode: 'stop' }, 'z', true);
    expect(g.activates).toEqual(['y']);
    expect(g.stops).toEqual(['x', 'z']);
  });
  it('requires a name and at least one item, and an end after the date', () => {
    const f = eventFormValues(undefined, TODAY);
    expect(validateEventForm(f)).toEqual(['name', 'items']);
    expect(validateEventForm({ ...f, name: 'x', activates: ['a'] })).toEqual([]);
    expect(validateEventForm({ ...f, name: 'x', activates: ['a'], end: '2020-01-01' })).toEqual([
      'end',
    ]);
  });
  it('builds an event, drops unknown items and keeps the id of an existing one', () => {
    const f = {
      ...eventFormValues(undefined, TODAY),
      name: ' Voyage ',
      activates: ['rent', 'gone'],
      stops: ['gone'],
    };
    const e = buildEvent(f, undefined, ['rent'], ['voyage']);
    expect(e).toEqual({
      id: 'voyage-2',
      name: 'Voyage',
      date: TODAY,
      activates: ['rent'],
      stops: [],
    });
    expect(buildEvent(f, e, ['rent'], []).id).toBe('voyage-2');
  });
  it('produces data the engine accepts', () => {
    const base = fictionalBudget();
    const f = {
      ...eventFormValues(undefined, TODAY),
      name: 'Test',
      activates: ['rent'],
      stops: ['power'],
      end: '2027-01-01',
    };
    const e: BudgetEvent = buildEvent(
      f,
      undefined,
      base.items.map((p) => p.id),
      [],
    );
    expect(validateBudgetData({ ...base, events: [e] })).toEqual([]);
  });
});

describe('item choices', () => {
  it('shows the amount in force and the day, none for a variable item', () => {
    const c = itemChoices(fictionalBudget().items, TODAY);
    expect(c.find((x) => x.id === 'rent')).toMatchObject({ amount: 80000, day: 5 });
    expect(c.find((x) => x.id === 'groceries')).toMatchObject({ amount: 25000, day: undefined });
  });
  it('names items in the order of the ids and skips unknown ones', () => {
    expect(namesOf(['power', 'zzz', 'rent'], fictionalBudget().items)).toEqual([
      'Électricité',
      'Loyer ou crédit',
    ]);
  });
});
