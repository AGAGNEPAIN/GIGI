import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  applyKey,
  entryToMinorUnits,
  groupDigits,
  stripGrouping,
  type EntryKey,
} from '../../../src/ui/amount-entry';

const d = (digit: string): EntryKey => ({ type: 'digit', digit });
const press = (start: string, keys: EntryKey[], exponent = 2) =>
  keys.reduce((t, k) => applyKey(t, k, exponent), start);
const MINUS: EntryKey = { type: 'minus' };
const BACK: EntryKey = { type: 'backspace' };
const DOT: EntryKey = { type: 'decimal' };

describe('amount entry', () => {
  it('types digits, toggles the sign and deletes', () => {
    expect(press('', [d('1'), d('2'), d('0'), d('0')])).toBe('1200');
    expect(press('1200', [MINUS])).toBe('-1200');
    expect(press('-1200', [MINUS])).toBe('1200');
    expect(press('-1200', [BACK, BACK, BACK, BACK])).toBe('');
    expect(press('', [MINUS, d('5')])).toBe('-5');
    expect(press('-5', [BACK])).toBe('');
  });
  it('never stacks leading zeros', () => {
    expect(press('', [d('0'), d('0'), d('7')])).toBe('7');
    expect(press('', [d('0')])).toBe('0');
  });
  it('decimals: one comma, at most `exponent` digits', () => {
    expect(press('12', [DOT, d('5'), d('0'), d('9')])).toBe('12,50');
    expect(press('', [DOT])).toBe('0,');
    expect(press('12,5', [DOT])).toBe('12,5');
    expect(press('12', [DOT], 0)).toBe('12');
  });
  it('limits the number of digits and ignores bad digits', () => {
    expect(press('123456789012', [d('3')])).toBe('123456789012');
    expect(press('1', [d('x')])).toBe('1');
  });
  it('converts to minor units, and to undefined while the text is not an amount yet', () => {
    expect(entryToMinorUnits('1184,50')).toBe(118450);
    expect(entryToMinorUnits('-280')).toBe(-28000);
    expect(entryToMinorUnits('12,')).toBe(1200);
    expect(entryToMinorUnits('')).toBeUndefined();
    expect(entryToMinorUnits('-')).toBeUndefined();
  });
  it('never returns negative zero', () => {
    for (const text of ['-0', '-0,', '-0,00', '0'])
      expect(Object.is(entryToMinorUnits(text), 0)).toBe(true);
  });
  it('property: any key sequence leaves a valid amount text', () => {
    const key = fc.oneof(
      fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9').map(d),
      fc.constant(MINUS),
      fc.constant(DOT),
      fc.constant(BACK),
    );
    fc.assert(
      fc.property(fc.array(key, { maxLength: 40 }), (keys) => {
        const text = press('', keys);
        expect(text).toMatch(/^-?(\d*(,\d{0,2})?)$/);
        expect(text).not.toMatch(/^-?0\d/);
        const units = entryToMinorUnits(text);
        if (units !== undefined) expect(Object.is(units, -0)).toBe(false);
      }),
    );
  });
});

describe('groupDigits / stripGrouping', () => {
  const NB = '\u00a0';
  it('groups the whole part by thousands with a no-break space, like the mockups', () => {
    expect(groupDigits('2400')).toBe(`2${NB}400`);
    expect(groupDigits('1200')).toBe(`1${NB}200`);
    expect(groupDigits('-1184,50')).toBe(`-1${NB}184,50`);
    expect(groupDigits('1234567,5')).toBe(`1${NB}234${NB}567,5`);
  });
  it('leaves short, empty and in-progress texts alone', () => {
    for (const t of ['', '-', '5', '999', '12,', '0,25']) expect(groupDigits(t)).toBe(t);
  });
  it('is undone by stripGrouping (any kind of space)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10 ** 12 }), fc.boolean(), (n, neg) => {
        const raw = `${neg ? '-' : ''}${n}`;
        expect(stripGrouping(groupDigits(raw))).toBe(raw);
      }),
    );
    expect(stripGrouping('1 184\u202f000')).toBe('1184000');
  });
});
