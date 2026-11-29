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
import {
  horizonCurve,
  horizonStart,
} from '../../../../src/ui/screens/home-checkpoint-simulate/horizon';
import {
  dayAxis,
  evenIndices,
  monthAxis,
} from '../../../../src/ui/screens/home-checkpoint-simulate/chart-labels';
import { wholeUnits } from '../../../../src/ui/screens/home-checkpoint-simulate/money-text';
import { buildQuery, withQuery } from '../../../../src/ui/screens/home-checkpoint-simulate/query';
import {
  incomeOn,
  incomeWordKey,
  nextIncomeAfter,
} from '../../../../src/ui/screens/home-checkpoint-simulate/income';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { addMonths, endOfMonth, type BudgetData } from '../../../../src/engine';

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

describe('horizon', () => {
  const d = fictionalBudget();
  it('starts today, or on the last balance when that one is dated later', () => {
    expect(horizonStart(d, '2026-11-28')).toBe('2026-11-28');
    expect(horizonStart(d, '2026-11-01')).toBe('2026-11-15');
    expect(horizonStart({ ...d, checkpoints: [] }, '2026-11-28')).toBeUndefined();
  });
  it('covers whole months: the current month counts as the first', () => {
    for (const months of [1, 12, 24, 36]) {
      const c = horizonCurve(d, '2026-11-28', months);
      expect(c[0]!.date).toBe('2026-11-28');
      expect(c.at(-1)!.date).toBe(endOfMonth(addMonths('2026-11', months - 1)));
    }
  });
  it('is empty without a balance', () => {
    const empty: BudgetData = { ...d, checkpoints: [] };
    expect(horizonCurve(empty, '2026-11-28')).toEqual([]);
  });
});

describe('chart labels', () => {
  it('spreads indices evenly, first and last included', () => {
    expect(evenIndices(351, 5)).toEqual([0, 88, 175, 263, 350]);
    expect(evenIndices(3, 5)).toEqual([0, 1, 2]);
    expect(evenIndices(1, 5)).toEqual([0]);
    expect(evenIndices(0, 5)).toEqual([]);
  });
  it('property: indices are increasing and inside the series', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1200 }), fc.integer({ min: 2, max: 8 }), (n, count) => {
        const idx = evenIndices(n, count);
        expect(idx[0]).toBe(0);
        expect(idx.at(-1)).toBe(n - 1);
        expect(idx.every((v, i) => i === 0 || v > idx[i - 1]!)).toBe(true);
      }),
    );
  });
  it('labels a long curve by month and a short one by day', () => {
    const c = horizonCurve(fictionalBudget(), '2026-11-15', 12);
    expect(monthAxis(c)).toEqual(['nov.', 'févr.', 'mai', 'août', 'oct.']);
    expect(dayAxis(c.slice(0, 16))).toEqual(['15 nov.', '23 nov.', '30 nov.']);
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
  it('finds the income of a day and the next one', () => {
    expect(incomeOn(d, '2026-11-28')).toMatchObject({
      label: 'Salaire',
      amount: 240000,
      type: 'base',
    });
    expect(incomeOn(d, '2026-11-27')).toBeUndefined();
    expect(nextIncomeAfter(d, '2026-11-28')).toMatchObject({ date: '2026-12-28' });
    expect(nextIncomeAfter(d, '2026-11-27')).toMatchObject({ date: '2026-11-28' });
  });
  it('names the base income "salaire" and the others "revenu"', () => {
    expect(incomeWordKey('base')).toBe('hcs.incomeWord.base');
    expect(incomeWordKey('bonus')).toBe('hcs.incomeWord.other');
  });
  it('has no next income without any income', () => {
    expect(nextIncomeAfter({ ...d, incomes: [] }, '2026-11-28')).toBeUndefined();
  });
});
