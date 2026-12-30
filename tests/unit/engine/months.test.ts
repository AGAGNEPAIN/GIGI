import { describe, expect, it } from 'vitest';
import { varyingPayBudget } from '../../../src/demo/pay';
import {
  alignMonthStart,
  confirmArrival,
  currentMonth,
  livingNow,
  monthStart,
  type BudgetData,
} from '../../../src/engine';
import { buildTableView } from '../../../src/ui/screens/items-table-closing/table-model';

const base = varyingPayBudget();
const d: BudgetData = { ...base, budget: { ...base.budget, startsWithPay: true } };
const paidOn = (date: string, data = d) =>
  confirmArrival(data, {
    arrival: { incomeId: 'salary', month: '2026-12', date },
    inBalance: false,
  });

describe('a month that starts with the pay', () => {
  it('waits for the pay, however late it is', () => {
    for (const day of ['2026-12-28', '2026-12-30', '2026-12-31', '2027-01-04'])
      expect(currentMonth(d, day)).toBe('2026-12');
    expect(monthStart(d, '2027-01', '2026-12-28')).toEqual({ date: '2026-12-31', estimated: true });
    expect(currentMonth(base, '2026-12-30')).toBe('2027-01');
  });

  it('starts on the day the pay arrived, and lasts until the next one', () => {
    for (const day of ['2026-12-26', '2026-12-28', '2026-12-30', '2027-01-04']) {
      const paid = paidOn(day);
      expect(monthStart(paid, '2027-01', day)).toEqual({ date: day, estimated: false });
      expect(currentMonth(paid, day)).toBe('2027-01');
      expect(currentMonth(paid, '2027-01-29')).toBe('2027-01');
    }
  });

  it('the table leaves what the home screen says, before and after the pay', () => {
    const check = (data: BudgetData, today: string) => {
      const v = buildTableView(data, today, 3);
      expect(v.columns[0]).toMatchObject({ month: currentMonth(data, today), isToday: true });
      expect(v.left[0]).toBe(livingNow(data, today)!.left);
      v.left.forEach((left, i) =>
        expect(
          (v.openings[i]!.value ?? 0) +
            v.incomes[i]! -
            v.charges[i]! -
            v.savings[i]! +
            v.gaps[i]! -
            v.kept[i]!,
        ).toBe(left),
      );
      // One pay a month, whatever the border.
      expect(v.incomes).toEqual([240000, 240000, 240000]);
      return v;
    };
    for (const today of ['2026-12-28', '2026-12-30', '2027-01-04']) check(d, today);
    for (const day of ['2026-12-28', '2026-12-30', '2027-01-04']) {
      const v = check(paidOn(day), day);
      expect(v.columns[0]!.start.date).toBe(day);
      expect(v.columns[0]!.end).toEqual({ date: '2027-01-30', estimated: true });
      expect(v.gaps[0]).toBe(0);
      expect(v.openings[0]!.date < day).toBe(true);
    }
  });

  it('a charge that left between the planned start and the real one counts once', () => {
    const early: BudgetData = {
      ...d,
      items: d.items.map((i) => (i.id === 'internet' ? { ...i, dayOfMonth: 29 } : i)),
    };
    const paid = paidOn('2026-12-31', early);
    const v = buildTableView(paid, '2026-12-31', 1);
    expect(v.gaps[0]).toBe(0);
    expect(v.left[0]).toBe(livingNow(paid, '2026-12-31')!.left);
    expect(v.openings[0]!.value).toBe(34000);
  });

  it('keeps the start day inside the days the pay can arrive on', () => {
    const on = (periodStartDay: number) =>
      alignMonthStart({ ...d, budget: { ...d.budget, periodStartDay } }).budget.periodStartDay;
    expect([1, 26, 27, 30, 31].map(on)).toEqual([27, 27, 27, 30, 31]);
  });

  it('without a varying main income, the day is fixed', () => {
    const fixed = { ...d, incomes: d.incomes.map((i) => ({ ...i, earliestDay: undefined })) };
    expect(currentMonth(fixed, '2026-12-30')).toBe('2027-01');
    expect(monthStart(fixed, '2027-01', '2026-12-30')).toEqual({
      date: '2026-12-29',
      estimated: false,
    });
  });
});
