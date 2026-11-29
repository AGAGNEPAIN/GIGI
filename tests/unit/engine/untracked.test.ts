import { describe, expect, it } from 'vitest';
import { assessBalance, dailyRate } from '../../../src/engine';
import { cents, checkpointsFromRates, cp, datasetA, datasetANoProvision, empty } from './fixtures';

describe('untracked-spending provision (§7.6, §8)', () => {
  it('data set A: rate of 33 per day', () => {
    const r = dailyRate(datasetA());
    expect(r.active).toBe(true);
    expect(r.rate).toBe(3300);
    expect(r.measures).toHaveLength(1);
  });
  it('less than a month of history: no provision', () => {
    const r = dailyRate(datasetANoProvision());
    expect(r.active).toBe(false);
    expect(r.rate).toBe(0);
    const short = empty({
      checkpoints: [cp('a', '2026-01-01', 100000), cp('b', '2026-01-20', 90000)],
    });
    expect(dailyRate(short).rate).toBe(0);
  });
  it('provision can be disabled', () => {
    const d = datasetA();
    d.budget.provisionEnabled = false;
    const r = dailyRate(d);
    expect(r.active).toBe(false);
    expect(r.rate).toBe(0);
  });
  it('an interval shorter than 7 days is merged with the next one', () => {
    const d = empty({
      checkpoints: [
        cp('a', '2026-01-01', 100000),
        cp('b', '2026-01-04', 99000),
        cp('c', '2026-02-01', 90000),
      ],
    });
    const r = dailyRate(d);
    expect(r.measures).toHaveLength(1);
    expect(r.measures[0]!.days).toBe(31);
    expect(r.rate).toBeCloseTo(10000 / 31, 6);
  });
  it('a trailing short interval waits for the next checkpoint', () => {
    const d = empty({
      checkpoints: [
        cp('a', '2026-01-01', 100000),
        cp('b', '2026-02-01', 90000),
        cp('c', '2026-02-03', 89000),
      ],
    });
    expect(dailyRate(d).measures).toHaveLength(1);
  });
  it('median over the last 6 months at most', () => {
    const dates = [
      '2025-12-01',
      '2026-01-01',
      '2026-02-01',
      '2026-03-01',
      '2026-04-01',
      '2026-05-01',
      '2026-06-01',
      '2026-07-01',
      '2026-08-01',
    ];
    const days = [31, 31, 28, 31, 30, 31, 30, 31];
    const rates = [9000, 9000, 100, 200, 300, 400, 500, 600];
    const d = empty({ checkpoints: checkpointsFromRates(dates, 10_000_000, rates, days) });
    const r = dailyRate(d);
    expect(r.measures.map((m) => m.rate)).toEqual([100, 200, 300, 400, 500, 600]);
    expect(r.rate).toBe(350);
  });
  it('a negative rate is floored at zero (no negative provision)', () => {
    const d = empty({
      checkpoints: [cp('a', '2026-01-01', 100000), cp('b', '2026-02-01', 120000)],
    });
    expect(dailyRate(d).rate).toBe(0);
  });
});

describe('guard rail when entering a balance', () => {
  const base = () =>
    empty({
      checkpoints: checkpointsFromRates(
        ['2026-01-01', '2026-02-01', '2026-03-01'],
        1_000_000,
        [1000, 1000],
        [31, 28],
      ),
    });
  const last = () => base().checkpoints.at(-1)!;

  it('first balance', () => {
    expect(assessBalance(empty(), '2026-01-01', cents(1000)).state).toBe('first');
  });
  it('consistent balance', () => {
    expect(assessBalance(base(), '2026-04-01', last().amount - 2 * 1000 * 31).state).toBe(
      'consistent',
    );
  });
  it('unusual balance: more than 3 times the median', () => {
    const r = assessBalance(base(), '2026-04-01', last().amount - 4 * 1000 * 31);
    expect(r.state).toBe('unusual');
    expect(r.expected).toBe(last().amount);
  });
  it('entry less than 7 days after the previous one', () => {
    expect(assessBalance(base(), '2026-03-04', 1).state).toBe('recent');
  });
});
