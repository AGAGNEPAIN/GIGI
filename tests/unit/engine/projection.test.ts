import { describe, expect, it } from 'vitest';
import { assessBalance, balanceAt, closeMonth, knownBalance } from '../../../src/engine';
import { cents, cp, datasetA, empty } from './fixtures';

describe('balance on a day', () => {
  const d = datasetA();

  it('is the entered balance on its day', () => {
    expect(balanceAt(d, '2026-11-15')).toBe(cents(1200));
    expect(balanceAt(d, '2026-10-15')).toBe(d.checkpoints[0]!.amount);
  });

  it('only counts the dated operations after the last balance', () => {
    // Car insurance on the 15th: already in the balance. Subscriptions on the 20th.
    expect(balanceAt(d, '2026-11-19')).toBe(cents(1200));
    expect(balanceAt(d, '2026-11-20')).toBe(cents(1175));
    expect(balanceAt(d, '2026-11-28')).toBe(cents(1175 + 2400));
  });

  it('spreads what no operation explains evenly between two balances', () => {
    // 33 a day in the fictional data; subscriptions of 25 on 20 Oct.
    expect(balanceAt(d, '2026-10-25')).toBe(d.checkpoints[0]!.amount - cents(25) - 10 * 3300);
  });

  it('undoes the operations before the first balance', () => {
    const one = { ...d, checkpoints: [d.checkpoints[1]!] };
    expect(balanceAt(one, '2026-11-14')).toBe(cents(1200 + 40));
  });

  it('is 0 without a balance', () => {
    expect(balanceAt(empty(), '2026-11-14')).toBe(0);
  });

  it('a closed month is a known balance until a later one is entered', () => {
    const closed = closeMonth(d, '2026-11');
    expect(knownBalance(closed)).toEqual({ date: '2026-11-30', amount: cents(3575) });
    const later = { ...closed, checkpoints: [...closed.checkpoints, cp('z', '2026-12-02', 5)] };
    expect(knownBalance(later)).toEqual({ date: '2026-12-02', amount: 5 });
  });
});

describe('typing mistake guard', () => {
  const d = datasetA();

  it('compares with the dated operations: a gap the money to live on explains is consistent', () => {
    // On 24 Nov 1,175 are expected; a month leaves 1,415 to live on.
    expect(assessBalance(d, '2026-11-24', cents(1175))).toMatchObject({
      state: 'consistent',
      expected: cents(1175),
      days: 9,
    });
    expect(assessBalance(d, '2026-11-24', cents(1175 - 1415)).state).toBe('consistent');
    expect(assessBalance(d, '2026-11-24', cents(1175 - 1416)).state).toBe('unusual');
    expect(assessBalance(d, '2026-11-24', cents(11840)).state).toBe('unusual');
  });

  it('allows more after a longer time', () => {
    const gap = (date: string) => assessBalance(d, date, 0).expected! - cents(2000);
    expect(assessBalance(d, '2026-11-25', gap('2026-11-25')).state).toBe('unusual');
    expect(assessBalance(d, '2027-01-14', gap('2027-01-14')).state).toBe('consistent');
  });

  it('never doubts a first balance, nor without anything to compare with', () => {
    expect(assessBalance(d, '2026-01-01', 1).state).toBe('first');
    const bare = empty({ checkpoints: [cp('a', '2026-01-01', 100000)] });
    expect(assessBalance(bare, '2026-03-01', -5_000_000).state).toBe('consistent');
  });
});
