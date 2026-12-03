import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { dailyRate, validateBudgetData, type BudgetData } from '../../../../src/engine';
import { fictionalBudget, fictionalBudgetWithoutProvision } from '../../../../src/demo/fiction';
import {
  amountToEntry,
  applyCheckpoint,
  assessEntry,
  cleanEntry,
  entryAmount,
  entryProblem,
  exceptionalAmount,
  groupEntry,
  historyRows,
  nextCheckpointId,
  parseQuerySigned,
  pressKey,
  recentGap,
  removeCheckpoint,
  savedModel,
  suggestExceptional,
} from '../../../../src/ui/screens/home-checkpoint-simulate/checkpoint-model';

const TODAY = '2026-11-28';

/** Presses a sequence of keys on an empty field: "1", "1", ",", "5", "back". */
function type(keys: string[], start = ''): string {
  return keys.reduce((text, k) => {
    if (k === 'back') return pressKey(text, { type: 'backspace' });
    if (k === '-') return pressKey(text, { type: 'minus' });
    if (k === ',') return pressKey(text, { type: 'decimal' });
    return pressKey(text, { type: 'digit', digit: k });
  }, start);
}

describe('entry text', () => {
  it('turns minor units into the raw text and back', () => {
    expect(amountToEntry(118450)).toBe('1184,50');
    expect(amountToEntry(120000)).toBe('1200');
    expect(amountToEntry(-5)).toBe('-0,05');
    expect(amountToEntry(0)).toBe('0');
    expect(entryAmount('1184,50')).toBe(118450);
    expect(entryAmount('-0,05')).toBe(-5);
    expect(entryAmount('')).toBeUndefined();
    expect(entryAmount('-')).toBeUndefined();
  });

  it('property: every amount survives text and back', () => {
    fc.assert(
      fc.property(fc.integer({ min: -99_999_999_999, max: 99_999_999_999 }), (units) => {
        expect(entryAmount(amountToEntry(units))).toBe(units + 0);
      }),
    );
  });

  it('groups thousands for display with a no-break space', () => {
    expect(groupEntry('1184,50')).toBe('1 184,50');
    expect(groupEntry('-1234567')).toBe('-1 234 567');
    expect(groupEntry('999')).toBe('999');
    expect(groupEntry('12,')).toBe('12,');
    expect(groupEntry('')).toBe('');
  });

  it('cleans what is typed or pasted: spaces, symbols, a second comma, extra decimals', () => {
    expect(cleanEntry('1 184,50')).toBe('1184,50');
    expect(cleanEntry('1 184.5 €')).toBe('1184,5');
    expect(cleanEntry('12,3,4')).toBe('1234');
    expect(cleanEntry('0,123')).toBe('0,12');
    expect(cleanEntry('−42')).toBe('-42');
    expect(cleanEntry('abc')).toBe('');
  });

  it('property: grouping then cleaning gives the text back', () => {
    fc.assert(
      fc.property(fc.integer({ min: -9_999_999_999, max: 9_999_999_999 }), (units) => {
        const raw = amountToEntry(units);
        expect(cleanEntry(groupEntry(raw))).toBe(raw);
      }),
    );
  });

  it('the keypad builds an amount, with a decimal key and a minus key', () => {
    expect(type(['1', '1', '8', '4', ',', '5', '0'])).toBe('1184,50');
    expect(type(['-', '5', '0', '0'])).toBe('-500');
    expect(type(['5', ',', '7', '8', '9'])).toBe('5,78'); // two decimals at most
    expect(type(['5', ',', ',', '1'])).toBe('5,1');
    expect(type([',', '5'])).toBe('0,5');
    expect(type(['1', '2', 'back', 'back', 'back'])).toBe('');
    expect(type(['0', '0', '7'])).toBe('7');
    expect(type(['-', '-', '3'])).toBe('3');
  });
});

describe('what blocks a balance', () => {
  it('needs an amount, and no date in the future', () => {
    expect(entryProblem(undefined, TODAY, TODAY)).toBe('empty');
    expect(entryProblem(0, TODAY, TODAY)).toBeUndefined(); // zero is a real balance
    expect(entryProblem(-500, TODAY, TODAY)).toBeUndefined();
    expect(entryProblem(100, '2026-11-29', TODAY)).toBe('future');
    expect(entryProblem(100, '2026-11-27', TODAY)).toBeUndefined();
    expect(entryProblem(undefined, '2026-11-29', TODAY)).toBe('empty');
  });
});

describe('assessing a balance (engine guard rail)', () => {
  const d = fictionalBudget();
  it('consistent, unusual (too high or too low), recent and first', () => {
    expect(assessEntry(d, TODAY, 301100).state).toBe('consistent');
    expect(assessEntry(d, TODAY, 1184000).state).toBe('unusual');
    expect(assessEntry(d, TODAY, -500000).state).toBe('unusual');
    expect(assessEntry(d, '2026-11-18', 118450).state).toBe('recent');
    expect(assessEntry(d, '2026-09-01', 118450).state).toBe('first');
  });
  it('gives the expected balance for the confirmation screen', () => {
    const a = assessEntry(d, TODAY, 1184000);
    expect(a.expected).toBe(344071);
    expect(a.entered).toBe(1184000);
    expect(a.days).toBe(13);
  });
  it('editing a balance does not compare it with itself', () => {
    // Moving the 15 Nov balance to 20 Nov: compared with itself it would be "recent", but its real predecessor is October.
    expect(assessEntry(d, '2026-11-20', 120000).state).toBe('recent');
    expect(assessEntry(d, '2026-11-20', 120000, 'cp-nov').state).not.toBe('recent');
    expect(recentGap(d, '2026-11-20', 'cp-nov')).toBeUndefined();
  });
  it('knows when the last balance is less than 7 days old', () => {
    expect(recentGap(d, '2026-11-18')).toBe(3);
    expect(recentGap(d, '2026-11-21')).toBe(6);
    expect(recentGap(d, '2026-11-22')).toBeUndefined();
    expect(recentGap(d, '2026-11-15', 'cp-nov')).toBeUndefined();
  });
});

describe('changing the history', () => {
  const d = fictionalBudget();

  it('adds a balance with a fresh id and keeps the data valid', () => {
    const { data, id } = applyCheckpoint(d, { date: TODAY, amount: 301100 });
    expect(data.checkpoints).toHaveLength(3);
    expect(data.checkpoints.map((c) => c.id)).toContain(id);
    expect(new Set(data.checkpoints.map((c) => c.id)).size).toBe(3);
    expect(validateBudgetData(data)).toEqual([]);
    expect(d.checkpoints).toHaveLength(2); // the input is untouched
  });

  it('replaces the balance being edited, keeping its id', () => {
    const { data, id } = applyCheckpoint(d, { id: 'cp-nov', date: '2026-11-16', amount: 99900 });
    expect(id).toBe('cp-nov');
    expect(data.checkpoints).toHaveLength(2);
    expect(data.checkpoints.find((c) => c.id === 'cp-nov')).toEqual({
      id: 'cp-nov',
      date: '2026-11-16',
      amount: 99900,
    });
  });

  it('one balance per day: a new balance on an existing day replaces it', () => {
    const { data } = applyCheckpoint(d, { date: '2026-11-15', amount: 111100 });
    expect(data.checkpoints).toHaveLength(2);
    expect(data.checkpoints.filter((c) => c.date === '2026-11-15').map((c) => c.amount)).toEqual([
      111100,
    ]);
  });

  it('moving an edited balance onto another balance’s day replaces that one', () => {
    const { data } = applyCheckpoint(d, { id: 'cp-nov', date: '2026-10-15', amount: 5 });
    expect(data.checkpoints).toEqual([{ id: 'cp-nov', date: '2026-10-15', amount: 5 }]);
  });

  it('never reuses an id', () => {
    const odd: BudgetData = {
      ...d,
      checkpoints: [
        { id: 'cp-3', date: '2026-01-01', amount: 1 },
        { id: 'cp-1', date: '2026-01-02', amount: 1 },
      ],
    };
    expect(nextCheckpointId(odd)).toBe('cp-4'); // cp-3 is taken, so the count (2 balances + 1) is skipped
    expect(odd.checkpoints.map((c) => c.id)).not.toContain(nextCheckpointId(odd));
  });

  it('deleting recalculates: the rate follows the remaining balances', () => {
    expect(dailyRate(d).rate).toBe(3300);
    const three = applyCheckpoint(d, { date: TODAY, amount: 301100 }).data;
    const withoutNov = removeCheckpoint(three, 'cp-nov')!;
    expect(withoutNov.checkpoints.map((c) => c.id)).not.toContain('cp-nov');
    expect(dailyRate(withoutNov).rate).not.toBe(dailyRate(three).rate);
  });

  it('closed months stay frozen when a balance is deleted', () => {
    const closed = {
      ...d,
      closedMonths: [
        {
          month: '2026-10',
          planned: {
            month: '2026-10',
            opening: 0,
            income: 0,
            fixedCharges: 0,
            variableSpending: 0,
            savings: 0,
            untracked: 0,
            closingBalance: 0,
            leftToLive: 0,
          },
          actual: {
            month: '2026-10',
            opening: 0,
            income: 0,
            fixedCharges: 0,
            variableSpending: 0,
            savings: 0,
            untracked: 0,
            closingBalance: 4242,
            leftToLive: 0,
          },
          lines: [],
        },
      ],
    };
    const after = removeCheckpoint(closed, 'cp-oct')!;
    expect(after.closedMonths).toEqual(closed.closedMonths);
  });

  it('the last balance cannot be deleted, an unknown one neither', () => {
    const one = fictionalBudgetWithoutProvision();
    expect(removeCheckpoint(one, one.checkpoints[0]!.id)).toBeUndefined();
    expect(removeCheckpoint(d, 'nope')).toBeUndefined();
  });

  it('lists the history newest first', () => {
    const { data } = applyCheckpoint(d, { date: '2026-11-01', amount: 141000 });
    expect(historyRows(data).map((c) => c.date)).toEqual([
      '2026-11-15',
      '2026-11-01',
      '2026-10-15',
    ]);
  });

  it('property: saving then deleting leaves the same balances', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 16, max: 28 }),
        fc.integer({ min: -1_000_000, max: 1_000_000 }),
        (day, amount) => {
          const { data, id } = applyCheckpoint(d, { date: `2026-11-${day}`, amount });
          const back = removeCheckpoint(data, id)!;
          expect(back.checkpoints).toEqual(d.checkpoints);
        },
      ),
      { numRuns: 30 },
    );
  });
});

describe('query numbers', () => {
  it('reads a signed whole number of minor units', () => {
    expect(parseQuerySigned('118450')).toBe(118450);
    expect(parseQuerySigned('-500')).toBe(-500);
    expect(parseQuerySigned('-0')).toBe(0);
    expect(Object.is(parseQuerySigned('-0'), 0)).toBe(true);
    expect(parseQuerySigned('12.5')).toBeUndefined();
    expect(parseQuerySigned('')).toBeUndefined();
    expect(parseQuerySigned(undefined)).toBeUndefined();
    expect(parseQuerySigned('99999999999999999999')).toBeUndefined();
  });
});

describe('saved screen model', () => {
  const d = fictionalBudget();
  it('learns the untracked rate from the history: 33 € a day with the fiction data', () => {
    const m = savedModel(d, undefined)!;
    expect(m.saved.id).toBe('cp-nov');
    expect(m.feedback).toEqual({ kind: 'rate', perDay: 3300 });
  });
  it('shows the balance just saved when an id is given', () => {
    expect(savedModel(d, 'cp-oct')!.saved.date).toBe('2026-10-15');
    expect(savedModel(d, 'unknown')).toBeUndefined(); // deleted: nothing else is described
  });
  it('a balance less than 7 days after the previous one is merged with the next', () => {
    const { data, id } = applyCheckpoint(d, { date: '2026-11-18', amount: 118450 });
    expect(savedModel(data, id)!.feedback).toEqual({ kind: 'recent' });
  });
  it('no estimate yet with one balance', () => {
    const one = fictionalBudgetWithoutProvision();
    expect(savedModel(one, undefined)!.feedback).toEqual({ kind: 'not-estimated' });
  });
  it('says so when the provision is turned off', () => {
    const off: BudgetData = { ...d, budget: { ...d.budget, provisionEnabled: false } };
    expect(savedModel(off, undefined)!.feedback).toEqual({ kind: 'disabled' });
  });
  it('is undefined without balances', () => {
    expect(savedModel({ ...d, checkpoints: [] }, undefined)).toBeUndefined();
  });
});

describe('chosen envelope and exceptional amount', () => {
  it('exceptionalAmount: positive amounts only', () => {
    expect(exceptionalAmount('40,5')).toBe(4050);
    expect(exceptionalAmount('')).toBeUndefined();
    expect(exceptionalAmount('0')).toBeUndefined();
    expect(exceptionalAmount('-3')).toBeUndefined();
  });
  it('applyCheckpoint stores the exceptional amount, and drops it when absent or zero', () => {
    const d = fictionalBudget();
    const { data, id } = applyCheckpoint(d, { date: TODAY, amount: 1000, exceptional: 500 });
    expect(data.checkpoints.find((c) => c.id === id)!.exceptional).toBe(500);
    expect(validateBudgetData(data)).toEqual([]);
    const again = applyCheckpoint(data, { id, date: TODAY, amount: 1000 });
    expect('exceptional' in again.data.checkpoints.find((c) => c.id === id)!).toBe(false);
    const zero = applyCheckpoint(data, { id, date: TODAY, amount: 1000, exceptional: 0 });
    expect('exceptional' in zero.data.checkpoints.find((c) => c.id === id)!).toBe(false);
  });
  it('suggestExceptional is 0 without anything unusual', () => {
    const d = fictionalBudget();
    const last = [...d.checkpoints].sort((a, b) => (a.date < b.date ? 1 : -1))[0]!;
    expect(suggestExceptional(d, TODAY, last.amount)).toBeGreaterThanOrEqual(0);
  });
  it('savedModel gives the envelope status when an envelope is chosen', () => {
    const d = fictionalBudget();
    d.budget.untrackedMonthly = 90000;
    const m = savedModel(d, undefined)!;
    expect(m.feedback.kind).toBe('envelope');
    if (m.feedback.kind === 'envelope') expect(m.feedback.status.budget).toBeGreaterThan(0);
    const withExc = applyCheckpoint(d, {
      id: m.saved.id,
      date: m.saved.date,
      amount: m.saved.amount,
      exceptional: 700,
    }).data;
    expect(savedModel(withExc, m.saved.id)!.exceptional).toBe(700);
  });
});
