import { describe, expect, it } from 'vitest';
import { balanceAt, curve, lowPoint, project, riskyMonths, todayView } from '../../../src/engine';
import { cents, datasetA } from './fixtures';

describe('projection (§7) on data set A', () => {
  it('the balance on the checkpoint date is the entered balance', () => {
    expect(balanceAt(datasetA(), '2026-11-15')).toBe(cents(1200));
  });
  it('occurrences dated up to the checkpoint day are already in the balance', () => {
    // Car insurance on the 15th: not counted. Subscriptions on the 20th: counted.
    expect(balanceAt(datasetA(), '2026-11-19')).toBe(cents(1200) - 4 * 3300 - 4 * 833 - 4 * 200);
    expect(balanceAt(datasetA(), '2026-11-20')).toBe(
      cents(1200) - cents(25) - 5 * 3300 - 5 * 833 - 5 * 200,
    );
  });
  it('low point the day before the salary', () => {
    // 27 Nov: 1,200 - 25 - 12 days x (833 + 200) - 12 days x 33
    expect(balanceAt(datasetA(), '2026-11-27')).toBe(65504);
    expect(lowPoint(curve(datasetA()))).toEqual({ date: '2026-11-27', balance: 65504 });
  });
  it('the salary on the 28th lifts the balance', () => {
    expect(balanceAt(datasetA(), '2026-11-28')).toBe(65504 - 833 - 200 - 3300 + cents(2400));
  });
  it('the curve covers 12 months from the checkpoint', () => {
    const c = curve(datasetA());
    expect(c[0]).toEqual({ date: '2026-11-15', balance: cents(1200) });
    expect(c.at(-1)!.date).toBe('2027-10-31');
  });
  it('no risky month without a purchase; the safety minimum creates some', () => {
    const d = datasetA();
    expect(riskyMonths(curve(d), 0)).toEqual([]);
    const r = riskyMonths(curve(d), cents(1000));
    expect(r[0]!.month).toBe('2026-11');
    expect(r[0]!.lowPoint).toEqual({ date: '2026-11-27', balance: 65504 });
  });
  it('low entered balance: overdraft appears before the salary, then again in December', () => {
    const r = riskyMonths(curve(datasetA(cents(400))), 0);
    expect(r.map((m) => m.month)).toEqual(['2026-11', '2026-12']);
    expect(r[0]!.lowPoint.balance).toBe(40000 - 2500 - 9996 - 2400 - 39600);
  });
  it('without provision (option), the curve is more optimistic', () => {
    const withP = project(datasetA(), '2026-11-27').at(-1)!.balance;
    const without = project(datasetA(), '2026-11-27', { withoutProvision: true }).at(-1)!.balance;
    expect(without - withP).toBe(39600);
  });
  it('before the first checkpoint: backward reconstruction', () => {
    const d = datasetA();
    d.checkpoints = [d.checkpoints[1]!];
    // Going back one day: the 15th had the car insurance (already in the entered balance) and that day's variable share
    expect(balanceAt(d, '2026-11-14')).toBe(cents(1200) + cents(40) + 833 + 200);
  });
});

describe('Today view', () => {
  it('end of month, low point until the next income, upcoming charges', () => {
    const t = todayView(datasetA(), '2026-11-20')!;
    expect(t.nextIncome).toBe('2026-11-28');
    expect(t.lowPoint).toEqual({ date: '2026-11-27', balance: 65504 });
    expect(t.endOfMonth.date).toBe('2026-11-30');
    expect(t.dailyRate).toBe(3300);
    expect(t.roomPerDay).toBe(Math.floor(65504 / 8));
    expect(t.upcoming[0]).toEqual({
      date: '2026-12-05',
      itemId: 'rent',
      label: 'Rent or mortgage',
      amount: -cents(800),
    });
  });
});
