import { describe, expect, it } from 'vitest';
import { addDays, simulate, type Purchase } from '../../../src/engine';
import { cents, cp, datasetA, datasetANoProvision, empty, income, item } from './fixtures';

const buy = (amount: number, date = '2026-11-20', extra: Partial<Purchase> = {}): Purchase => ({
  amount,
  date,
  mode: 'once',
  ...extra,
});

describe('"Can I afford it?" (F10) on data set A', () => {
  it('a 600 purchase on 20 Nov: tight, low point on 27 Nov', () => {
    const r = simulate(datasetA(), buy(cents(600)));
    expect(r.verdict).toBe('tight');
    expect(r.lowPoint).toEqual({ date: '2026-11-27', balance: 65504 - cents(600) });
    expect(r.lowPointWithout).toEqual({ date: '2026-11-27', balance: 65504 });
    expect(r.dailyRate).toBe(3300);
    expect(r.provisionMissing).toBe(false);
    expect(r.suggestedDate).toBeUndefined();
  });
  it('a 300 purchase: yes', () => {
    expect(simulate(datasetA(), buy(cents(300))).verdict).toBe('yes');
  });
  it('a 700 purchase: no, and it fits from the day the salary arrives', () => {
    const r = simulate(datasetA(), buy(cents(700)));
    expect(r.verdict).toBe('no');
    expect(r.lowPoint.balance).toBeLessThan(0);
    expect(r.suggestedDate).toBe('2026-11-28');
    expect(
      simulate(datasetA(), buy(cents(700), r.suggestedDate)).lowPoint.balance,
    ).toBeGreaterThanOrEqual(0);
  });
  it('without an estimated provision: flagged as less reliable', () => {
    const r = simulate(datasetANoProvision(), buy(cents(600)));
    expect(r.provisionMissing).toBe(true);
    expect(r.dailyRate).toBe(0);
    expect(r.verdict).toBe('yes');
  });
  it('the safety minimum and the overdraft change the verdict', () => {
    const d = datasetA();
    d.budget.minBalance = cents(100);
    expect(simulate(d, buy(cents(600))).verdict).toBe('no'); // 55 < 100 with no overdraft
    d.budget.overdraft = cents(50);
    expect(simulate(d, buy(cents(600))).verdict).toBe('tight'); // 55 >= 100 - 50
    expect(simulate(d, buy(cents(620))).verdict).toBe('no'); // 35 < 50
    d.budget.overdraft = cents(70);
    expect(simulate(d, buy(cents(620))).verdict).toBe('tight');
  });
  it('recurring purchase: installments, number of months or open-ended', () => {
    const d = datasetA();
    const three = simulate(d, buy(cents(10), '2026-11-20', { mode: 'recurring', installments: 3 }));
    const open = simulate(d, buy(cents(10), '2026-11-20', { mode: 'recurring' }));
    expect(three.curveWithout.at(-1)!.balance - three.curveWith.at(-1)!.balance).toBe(cents(30));
    expect(open.curveWithout.at(-1)!.balance - open.curveWith.at(-1)!.balance).toBe(cents(120)); // 12-month horizon: Nov to Oct
  });
  it('spreading a purchase: the installments add up to the total and the low point is milder', () => {
    const r = simulate(
      datasetA(),
      buy(cents(600), '2026-11-20', { mode: 'spread', installments: 3 }),
    );
    const end = r.curveWithout.length - 1;
    expect(r.curveWithout[end]!.balance - r.curveWith[end]!.balance).toBe(cents(600));
    expect(r.lowPoint.balance).toBeGreaterThan(65504 - cents(600));
  });
  it('the simulated purchase is never saved', () => {
    const d = datasetA();
    const before = JSON.stringify(d);
    simulate(d, buy(cents(600)));
    expect(JSON.stringify(d)).toBe(before);
  });
});

describe('suggested date', () => {
  // Salary 2,000 on the 28th, rent 1,500 on the 5th, 300 on 15 Nov, no provision.
  const d = empty({
    incomes: [income('salary', cents(2000), 28)],
    items: [item('rent', 'Rent', 'recurring', cents(1500), { dayOfMonth: 5 })],
    checkpoints: [cp('a', '2026-11-15', cents(300))],
  });
  it('is the first day from which the purchase passes, and not the day before', () => {
    const r = simulate(d, buy(cents(1000)));
    expect(r.verdict).toBe('no');
    expect(r.suggestedDate).toBe('2026-12-28');
    expect(simulate(d, buy(cents(1000), r.suggestedDate)).lowPoint.balance).toBeGreaterThanOrEqual(
      0,
    );
    expect(
      simulate(d, buy(cents(1000), addDays(r.suggestedDate!, -1))).lowPoint.balance,
    ).toBeLessThan(0);
  });
});

describe('example from document 01 section 8 (illustrative values)', () => {
  it('1,200 on 15 Dec, 350 planned, 33/day, 600 purchase on the 20th: low about -280 on the 31st', () => {
    const d = empty({
      incomes: [income('salary', cents(2600), 1, { start: '2027-01-01' })],
      items: [item('planned', 'Remaining charges', 'one-off', cents(350), { start: '2026-12-20' })],
      checkpoints: [
        cp('a', '2026-11-15', cents(1200) + 3300 * 30),
        cp('b', '2026-12-15', cents(1200)),
      ],
    });
    const r = simulate(d, buy(cents(600), '2026-12-20'));
    expect(r.dailyRate).toBe(3300);
    expect(r.lowPoint).toEqual({
      date: '2026-12-31',
      balance: cents(1200) - cents(350) - 3300 * 16 - cents(600),
    });
    expect(r.lowPoint.balance).toBe(-27800);
    expect(r.verdict).toBe('no');
  });
});
