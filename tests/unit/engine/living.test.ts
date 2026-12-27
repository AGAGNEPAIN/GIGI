import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addMonths,
  closeMonth,
  extraExpense,
  livingNow,
  monthsAhead,
  payingMonth,
  shortages,
  tightestMonth,
  typicalMonth,
  type BudgetData,
} from '../../../src/engine';
import { cents, cp, datasetA, empty, income, item } from './fixtures';

const TODAY = '2026-11-28';
const CHARGES = cents(800 + 90 + 30 + 40 + 25);

const now = (d: BudgetData, today = TODAY) => livingNow(d, today)!;
const ahead = (d: BudgetData, today = TODAY) => monthsAhead(d, now(d, today));

describe('what is left until the next pay', () => {
  it('is the balance, plus the incomes, less the dated charges, without any everyday spending', () => {
    const n = now(datasetA());
    expect(n).toMatchObject({
      from: TODAY,
      balance: { date: '2026-11-15', amount: cents(1200) },
      nextIncome: '2026-12-28',
      payDay: 28,
      until: '2026-12-27',
      days: 30,
      income: cents(2400),
      charges: cents(25) + CHARGES,
      savings: 0,
      left: cents(2590),
    });
    expect(n.operations.map((o) => o.itemId)).not.toContain('groceries');
  });

  it('stops at the eve of the pay, and moves on once the pay is received', () => {
    expect(now(datasetA(), '2026-11-27')).toMatchObject({
      nextIncome: TODAY,
      until: '2026-11-27',
      days: 1,
      left: cents(1175),
    });
    expect(now(datasetA(), '2026-12-28').nextIncome).toBe('2027-01-28');
  });

  it('counts the savings in full and keeps the safety minimum aside', () => {
    const d = datasetA();
    d.items.push(item('save', 'Savings', 'savings', cents(300), { dayOfMonth: 2 }));
    d.budget.minBalance = cents(100);
    expect(now(d)).toMatchObject({ savings: cents(300), left: cents(2590 - 300 - 100) });
  });

  it('is negative when the charges do not fit before the pay', () => {
    const d = { ...datasetA(), checkpoints: [cp('c', '2026-11-15', cents(10))] };
    expect(now(d, '2026-11-20')).toMatchObject({ left: cents(-15), days: 8 });
  });

  it('a small income after the charges does not hide the lowest day', () => {
    const d = empty({
      incomes: [
        income('salary', cents(2000), 28),
        income('bonus', cents(100), 20, { type: 'bonus' }),
      ],
      items: [item('rent', 'Rent', 'recurring', cents(500), { dayOfMonth: 5 })],
      checkpoints: [cp('c', '2026-12-01', cents(520))],
    });
    // 20 are left on 5 Dec; the 100 of 20 Dec only come later.
    expect(now(d, '2026-12-01')).toMatchObject({ nextIncome: '2026-12-28', left: cents(20) });
  });

  it('a large one-off income counts as a pay', () => {
    const d = empty({
      incomes: [
        income('salary', cents(2000), 28),
        income('early', cents(1900), 1, {
          type: 'one-off',
          periodicity: 'one-off',
          start: '2026-12-20',
        }),
      ],
      checkpoints: [cp('c', '2026-12-01', cents(100))],
    });
    expect(now(d, '2026-12-01').nextIncome).toBe('2026-12-20');
  });

  it('without income: the figure covers the 12 months ahead, and no month follows', () => {
    const d = { ...datasetA(), incomes: [] };
    const n = now(d);
    expect(n.nextIncome).toBeUndefined();
    expect(n.until).toBe('2027-10-31');
    expect(monthsAhead(d, n)).toEqual([]);
  });

  it('starts from the balances that were entered only, never from a closed month', () => {
    const d = { ...datasetA(), checkpoints: [cp('c', '2026-09-15', cents(1200))] };
    expect(now(closeMonth(d, '2026-10'))).toEqual(now(d));
  });

  it('is undefined without a balance; a balance dated after today is the start', () => {
    expect(livingNow({ ...datasetA(), checkpoints: [] }, TODAY)).toBeUndefined();
    expect(now(datasetA(), '2026-11-01').from).toBe('2026-11-15');
  });
});

describe('the months after the next pay', () => {
  it('each month lives on its own income: nothing is carried over', () => {
    const months = ahead(datasetA());
    expect(months).toHaveLength(12);
    expect(months[0]!.month).toBe('2027-01');
    for (const m of months)
      expect(m).toMatchObject({ income: cents(2400), charges: CHARGES, left: cents(1415) });
  });

  it('does not depend on the balance', () => {
    expect(ahead(datasetA(cents(9000)))).toEqual(ahead(datasetA()));
  });

  it('goes from one pay to the next, whatever day the budget month starts on', () => {
    for (const periodStartDay of [1, 10, 28, 31]) {
      const d = datasetA();
      d.budget.periodStartDay = periodStartDay;
      d.items.push(
        item('one', 'One', 'one-off', cents(100), { start: '2027-01-27' }),
        item('two', 'Two', 'one-off', cents(200), { start: '2027-01-28' }),
      );
      const lefts = ahead(d).map((m) => m.left);
      expect(lefts.slice(0, 3), `start day ${periodStartDay}`).toEqual(
        [1315, 1215, 1415].map(cents),
      );
    }
  });

  it('a pay due on the 31st keeps one pay in every month, even the short ones', () => {
    const d = empty({
      incomes: [income('salary', cents(2700), 31)],
      checkpoints: [cp('c', '2026-11-29', cents(200))],
    });
    expect(now(d, '2026-11-29')).toMatchObject({ nextIncome: '2026-11-30', payDay: 31 });
    expect(ahead(d, '2026-11-29').map((m) => m.income)).toEqual(Array(12).fill(cents(2700)));
  });

  it('names the month that pays for a given day', () => {
    const n = now(datasetA());
    expect(payingMonth(n, '2026-12-27')).toBeUndefined();
    expect(payingMonth(n, '2026-12-28')).toBe('2027-01');
    expect(payingMonth(n, '2027-01-27')).toBe('2027-01');
    expect(payingMonth(n, '2027-01-28')).toBe('2027-02');
  });

  it('property: income, charges and savings of the months are those of the dates they cover', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 31 }),
        fc.integer({ min: 1, max: 31 }),
        fc.integer({ min: 1, max: 31 }),
        (payDay, chargeDay, periodStartDay) => {
          const d = empty({
            incomes: [income('salary', 200000, payDay)],
            items: [item('rent', 'Rent', 'recurring', 70000, { dayOfMonth: chargeDay })],
            checkpoints: [cp('c', '2026-11-15', 100000)],
          });
          d.budget.periodStartDay = periodStartDay;
          const months = monthsAhead(d, livingNow(d, '2026-11-15')!);
          expect(months.every((m) => m.income === 200000)).toBe(true);
          const total = months.reduce((s, m) => s + m.charges, 0);
          // One charge a month; the clamped days of short months may move one across the ends.
          expect(Math.abs(total - 12 * 70000)).toBeLessThanOrEqual(70000);
        },
      ),
    );
  });
});

describe('the usual month, the tightest one and the months at risk', () => {
  const tax = item('tax', 'Tax', 'recurring', cents(300), {
    periodicity: 'yearly',
    dayOfMonth: 15,
    start: '2027-03-15',
  });

  it('finds the month that leaves the least and what makes it so', () => {
    const d = datasetA();
    d.items.push(tax);
    const months = ahead(d);
    const usual = typicalMonth(months)!;
    const tight = tightestMonth(months)!;
    expect(usual.left).toBe(cents(1415));
    expect([tight.month, tight.left]).toEqual(['2027-03', cents(1115)]);
    expect(extraExpense(tight, usual)).toMatchObject({ itemId: 'tax', amount: cents(-300) });
    expect(extraExpense(usual, usual)).toBeUndefined();
    expect(shortages(now(d), months)).toEqual([]);
  });

  it('a month is at risk when its income does not cover its charges and savings', () => {
    const d = datasetA();
    d.items.push({ ...tax, versions: [{ effectiveFrom: '2027-03-15', amount: cents(1500) }] });
    expect(shortages(now(d), ahead(d))).toEqual([{ month: '2027-03', missing: cents(85) }]);
  });

  it('money missing before the next pay comes first, without a month', () => {
    const d = { ...datasetA(), checkpoints: [cp('c', '2026-11-15', 0)] };
    expect(shortages(now(d, '2026-11-20'), ahead(d, '2026-11-20'))[0]).toEqual({
      missing: cents(25),
    });
  });

  it('the usual month is one of the months, the first of the tightest wins', () => {
    const months = ahead(datasetA());
    expect(tightestMonth(months)).toBe(months[0]);
    expect(months).toContain(typicalMonth(months));
    expect(typicalMonth([])).toBeUndefined();
    expect(months.at(-1)!.month).toBe(addMonths(months[0]!.month, 11));
  });
});
