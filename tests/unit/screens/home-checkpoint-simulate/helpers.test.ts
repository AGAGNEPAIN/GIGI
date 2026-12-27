import { beforeAll, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { commonFr } from '../../../../src/ui/i18n/common';
import { registerMessages, setLocale } from '../../../../src/ui/i18n/index.svelte';
import { homeCheckpointSimulateFr } from '../../../../src/ui/screens/home-checkpoint-simulate/messages';
import {
  agoText,
  daysSince,
  spokenDay,
  staleDays,
  STALE_AFTER_DAYS,
} from '../../../../src/ui/screens/home-checkpoint-simulate/text';
import { wholeUnits } from '../../../../src/ui/screens/home-checkpoint-simulate/money-text';
import { buildQuery, withQuery } from '../../../../src/ui/screens/home-checkpoint-simulate/query';
import {
  incomeOn,
  incomeWordKey,
} from '../../../../src/ui/screens/home-checkpoint-simulate/income';
import { fictionalBudget } from '../../../../src/demo/fiction';

beforeAll(() => {
  registerMessages('fr', commonFr);
  registerMessages('fr', homeCheckpointSimulateFr);
  setLocale('fr');
});

describe('relative days', () => {
  it('says "aujourd’hui", "hier", "il y a N jours"', () => {
    expect(agoText(0)).toBe('aujourd’hui');
    expect(agoText(-3)).toBe('aujourd’hui');
    expect(agoText(1)).toBe('hier');
    expect(agoText(2)).toBe('il y a 2 jours');
    expect(agoText(41)).toBe('il y a 41 jours');
  });
  it('counts whole days and never goes negative', () => {
    expect(daysSince('2026-11-15', '2026-12-26')).toBe(41);
    expect(daysSince('2026-11-15', '2026-11-15')).toBe(0);
    expect(daysSince('2026-11-15', '2026-11-10')).toBe(0);
  });
  it('is stale after more than 30 days only', () => {
    expect(STALE_AFTER_DAYS).toBe(30);
    expect(staleDays('2026-11-15', '2026-12-15')).toBeUndefined();
    expect(staleDays('2026-11-15', '2026-12-16')).toBe(31);
    expect(staleDays(undefined, '2026-12-16')).toBeUndefined();
  });
  it('speaks dates the way a screen reader should', () => {
    expect(spokenDay('2026-11-28')).toBe('28 novembre');
    expect(spokenDay('2026-11-01')).toBe('1er novembre');
    expect(spokenDay('2026-12-01')).toBe('1er décembre');
    expect(spokenDay('2026-11-28', 'en-GB')).toBe('28 November');
  });
});

describe('whole units', () => {
  it('rounds balances down: never overstates, keeps a negative balance negative', () => {
    expect(wholeUnits(199001)).toBe(199000);
    expect(wholeUnits(-57495)).toBe(-57500);
    expect(wholeUnits(-1)).toBe(-100);
    expect(wholeUnits(0)).toBe(0);
    expect(Object.is(wholeUnits(50), 0)).toBe(true);
  });
  it('property: result is a whole unit, within one unit below the amount', () => {
    fc.assert(
      fc.property(fc.integer({ min: -10_000_000, max: 10_000_000 }), (units) => {
        const w = wholeUnits(units);
        expect(Math.abs(w % 100)).toBe(0);
        expect(w).toBeLessThanOrEqual(units);
        expect(units - w).toBeLessThan(100);
      }),
    );
  });
});

describe('query strings', () => {
  it('keeps the order, drops unset values and encodes the rest', () => {
    expect(buildQuery({ amount: 60000, date: '2026-11-20', mode: undefined })).toBe(
      'amount=60000&date=2026-11-20',
    );
    expect(buildQuery({ a: 'x y' })).toBe('a=x%20y');
    expect(withQuery('/simulate', {})).toBe('/simulate');
    expect(withQuery('/simulate', { amount: 5 })).toBe('/simulate?amount=5');
  });
});

describe('incomes', () => {
  const d = fictionalBudget();
  it('finds the income of a day', () => {
    expect(incomeOn(d, '2026-11-28')).toMatchObject({
      label: 'Salaire',
      amount: 240000,
      type: 'base',
    });
    expect(incomeOn(d, '2026-11-27')).toBeUndefined();
  });
  it('names the base income "salaire" and the others "revenu"', () => {
    expect(incomeWordKey('base')).toBe('hcs.incomeWord.base');
    expect(incomeWordKey('bonus')).toBe('hcs.incomeWord.other');
  });
});
