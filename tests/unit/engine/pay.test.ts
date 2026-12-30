import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { PAY_LATE_DAY, PAY_OPEN_DAY, varyingPayBudget } from '../../../src/demo/pay';
import {
  addDays,
  addMonths,
  asOf,
  assessBalance,
  awaitedOperations,
  balanceAt,
  closeMonth,
  confirmArrival,
  earliestDate,
  expectedPay,
  forgetIncome,
  livingNow,
  monthsAhead,
  monthSummary,
  occurrencesBetween,
  occurrencesOf,
  removeArrival,
  reopenMonth,
  simulate,
  validateBudgetData,
  withArrivals,
  type Arrival,
  type BudgetData,
} from '../../../src/engine';

const arrive = (d: BudgetData, date: string, inBalance = false, extra: Partial<Arrival> = {}) =>
  confirmArrival(d, {
    arrival: { incomeId: 'salary', month: '2026-12', date, ...extra },
    inBalance,
  });
const datesOf = (d: BudgetData, id: string, from = '2026-12-01', to = '2027-01-20') =>
  occurrencesBetween(d, from, to)
    .filter((o) => o.itemId === id)
    .map((o) => o.date);

describe('an income without a fixed day', () => {
  it('is counted on its latest date, with what is paid with it', () => {
    const d = varyingPayBudget();
    expect(validateBudgetData(d)).toEqual([]);
    expect(datesOf(d, 'salary')).toEqual(['2026-12-31']);
    expect(datesOf(d, 'rent')).toEqual(['2026-12-31']);
    const now = livingNow(d, PAY_OPEN_DAY)!;
    expect(now).toMatchObject({ left: 34000, nextIncome: '2026-12-31', late: false, days: 3 });
  });

  it('can arrive from its earliest day, which may be in the month before', () => {
    const [salary] = varyingPayBudget().incomes;
    expect(earliestDate(salary!, '2026-12-31')).toBe('2026-12-27');
    expect(earliestDate({ ...salary!, earliestDay: 28, dayOfMonth: 3 }, '2027-03-03')).toBe(
      '2027-02-28',
    );
    const d = varyingPayBudget();
    expect(expectedPay(d, '2026-12-26')).toMatchObject({ open: false, earliest: '2026-12-27' });
    expect(expectedPay(d, PAY_OPEN_DAY)).toMatchObject({
      open: true,
      due: '2026-12-31',
      lateDays: 0,
      amount: 240000,
    });
    expect(expectedPay(d, PAY_OPEN_DAY)!.paidWith.map((p) => p.itemId)).toEqual([
      'rent',
      'power',
      'savings',
    ]);
  });

  it('moves everything to the day it arrives, and counts once', () => {
    const d = arrive(varyingPayBudget(), PAY_OPEN_DAY);
    expect(datesOf(d, 'salary')).toEqual([PAY_OPEN_DAY]);
    expect(datesOf(d, 'rent')).toEqual([PAY_OPEN_DAY]);
    const now = livingNow(d, PAY_OPEN_DAY)!;
    // 340 + 2400 - 1090 paid with it - 95 of the other charges.
    expect(now).toMatchObject({ left: 155500, nextIncome: '2027-01-31', income: 240000 });
    expect(expectedPay(d, PAY_OPEN_DAY)).toMatchObject({ month: '2027-01', open: false });
    // The same figure on the days after, its latest date included.
    for (const day of ['2026-12-30', '2026-12-31', '2027-01-04'])
      expect(livingNow(d, day)!.left).toBe(155500);
  });

  it('is not counted while it is late, nor what is paid with it', () => {
    const d = varyingPayBudget();
    const now = livingNow(d, PAY_LATE_DAY)!;
    expect(now).toMatchObject({ left: 34000, late: true });
    expect(expectedPay(d, PAY_LATE_DAY)).toMatchObject({ lateDays: 2, month: '2026-12' });
    expect(monthsAhead(d, now)[0]).toMatchObject({ month: '2027-01', left: 240000 - 118500 });
    // A purchase today is weighed against the money that is there.
    const buy = { amount: 50000, date: PAY_LATE_DAY, mode: 'once' as const };
    expect(simulate(d, buy, PAY_LATE_DAY)!.verdict).toBe('no');
    expect(livingNow(arrive(d, PAY_LATE_DAY), PAY_LATE_DAY)!.left).toBe(155500);
  });

  it('starts from what was really received', () => {
    const d = arrive(varyingPayBudget(), PAY_OPEN_DAY, false, { amount: 250000 });
    expect(livingNow(d, PAY_OPEN_DAY)!.left).toBe(165500);
  });

  it('keeps an item that has not left yet to be paid, until a balance holds it', () => {
    const d = arrive(varyingPayBudget(), PAY_OPEN_DAY, false, { waiting: ['rent'] });
    const day = '2027-01-08';
    const now = livingNow(d, day)!;
    expect(now.left).toBe(155500);
    expect([...now.operations, ...now.later].find((o) => o.itemId === 'rent')).toMatchObject({
      waits: true,
      date: addDays(day, 1),
    });
    const asked = awaitedOperations(d, day);
    expect(asked.map((a) => [a.itemId, a.waiting])).toEqual([['rent', true]]);
    const paid = { ...d, checkpoints: [...d.checkpoints, { id: 'c', date: day, amount: 100000 }] };
    expect(awaitedOperations(paid, '2027-01-10')).toEqual([]);
    expect(datesOf(asOf(paid, day), 'rent', addDays(day, 1), '2027-01-30')).toEqual([]);
  });

  it('asks nothing of a balance entered the same day: the user says whether it is in', () => {
    const base = varyingPayBudget();
    const same = { ...base, checkpoints: [{ id: 'c', date: PAY_OPEN_DAY, amount: 34000 }] };
    expect(livingNow(arrive(same, PAY_OPEN_DAY, false), PAY_OPEN_DAY)!.left).toBe(155500);
    // Already in the balance, what was paid with it too: only the later charges are left.
    expect(livingNow(arrive(same, PAY_OPEN_DAY, true), PAY_OPEN_DAY)!.left).toBe(24500);
    const waits = arrive(same, PAY_OPEN_DAY, true, { waiting: ['rent'] });
    expect(livingNow(waits, PAY_OPEN_DAY)!.left).toBe(24500 - 80000);
  });

  it('is expected again when the arrival is undone', () => {
    const d = varyingPayBudget();
    const undone = removeArrival(arrive(d, PAY_OPEN_DAY), 'salary', '2026-12');
    expect(livingNow(undone, PAY_OPEN_DAY)).toEqual(livingNow(d, PAY_OPEN_DAY));
  });

  it('leaves its items on a fixed day when it is removed', () => {
    const d = forgetIncome(arrive(varyingPayBudget(), PAY_OPEN_DAY), 'salary');
    expect(d.arrivals).toEqual([]);
    expect(d.items.some((i) => i.payWith)).toBe(false);
    expect(datesOf(d, 'rent')).toEqual(['2026-12-31']);
  });
});

describe('a balance entered while the income is expected', () => {
  const answers = (d: BudgetData, day: string, no: string[]) =>
    awaitedOperations(d, day)
      .filter((a) => no.includes(a.itemId))
      .map(({ itemId, date }) => ({ itemId, date }));

  it('asks about the income first, then about what is paid with it', () => {
    const asked = awaitedOperations(varyingPayBudget(), PAY_OPEN_DAY);
    expect(asked.map((a) => a.itemId)).toEqual(['salary', 'rent', 'power', 'savings']);
    expect(asked[0]!.unconfirmed).toBe(true);
    expect(awaitedOperations(varyingPayBudget(), PAY_LATE_DAY).map((a) => a.itemId)).toEqual([
      'salary',
      'rent',
      'power',
      'savings',
    ]);
    // Already said: nothing more to ask.
    expect(awaitedOperations(arrive(varyingPayBudget(), PAY_OPEN_DAY), '2026-12-29')).toEqual([]);
  });

  it('an income that is in the balance has arrived: it is not counted again on its latest date', () => {
    const d = varyingPayBudget();
    const known = withArrivals(d, PAY_OPEN_DAY, answers(d, PAY_OPEN_DAY, ['rent']));
    expect(known.arrivals).toEqual([
      { incomeId: 'salary', month: '2026-12', date: PAY_OPEN_DAY, waiting: ['rent'] },
    ]);
    expect(withArrivals(d, PAY_OPEN_DAY, undefined)).toBe(d);
    // 340 + 2400 - 90 - 200: exactly what is expected.
    const pending = answers(d, PAY_OPEN_DAY, ['rent']);
    expect(assessBalance(d, PAY_OPEN_DAY, 245000, pending).expected).toBe(245000);
  });
});

describe('the months of the table', () => {
  it('an income that arrives before its month starts stays in it, with what is paid with it', () => {
    const d = varyingPayBudget();
    const before = monthSummary(d, '2027-01').actual;
    const after = monthSummary(arrive(d, PAY_OPEN_DAY), '2027-01').actual;
    // The month starts on the 29th: the salary of the 28th is taken out of the balance it starts with.
    expect(after).toEqual(before);
    expect(after.income).toBe(240000);
    expect(balanceAt(arrive(d, PAY_OPEN_DAY), PAY_OPEN_DAY)).toBe(34000 + 240000 - 109000);
  });

  it('closed months keep telling the real balance to the months after them', () => {
    const d = arrive({ ...varyingPayBudget() }, PAY_OPEN_DAY);
    const closed = closeMonth(d, '2026-12', PAY_LATE_DAY);
    expect(balanceAt(closed, '2027-01-28')).toBe(balanceAt(d, '2027-01-28'));
    expect(reopenMonth(closed, '2026-12')).toEqual(d);
    expect(closeMonth(varyingPayBudget(), '2026-12', PAY_LATE_DAY).arrivals).toBeUndefined();
  });

  it('every operation belongs to one month, and each month starts with what the last one ended with', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 20 }),
        fc.integer({ min: 1, max: 31 }),
        fc.boolean(),
        fc.boolean(),
        (shift, startDay, confirmed, waits) => {
          const base = varyingPayBudget();
          const today = addDays('2026-12-27', shift);
          let d: BudgetData = { ...base, budget: { ...base.budget, periodStartDay: startDay } };
          if (confirmed) d = arrive(d, today, false, waits ? { waiting: ['rent'] } : {});
          d = asOf(d, today);
          const months = Array.from({ length: 5 }, (_, i) => addMonths('2026-11', i));
          const summaries = months.map((m) => monthSummary(d, m).actual);
          summaries.slice(1).forEach((s, i) => {
            expect(s.opening).toBe(summaries[i]!.closingBalance);
            // After the last balance nothing is unexplained.
            if (i >= 2) expect(s.untracked).toBe(0);
          });
          const all = occurrencesBetween(d, '2026-10-01', '2027-05-31').length;
          expect(occurrencesOf(d, '2026-10-01', '2027-05-31')).toHaveLength(all);
        },
      ),
    );
  });
});

describe('validation', () => {
  it('refuses malformed arrivals and days', () => {
    const d = varyingPayBudget();
    const bad = {
      ...d,
      incomes: [{ ...d.incomes[0]!, earliestDay: 40 }],
      arrivals: [{ incomeId: 'salary', month: '2026-13', date: 'x' }],
    };
    expect(validateBudgetData(bad)).toHaveLength(2);
  });
});
