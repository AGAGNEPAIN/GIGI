import { describe, expect, it } from 'vitest';
import { PAY_LATE_DAY, PAY_OPEN_DAY, varyingPayBudget } from '../../../../src/demo/pay';
import { balanceAt, confirmArrival, livingNow, type BudgetData } from '../../../../src/engine';
import { applyCheckpoint } from '../../../../src/ui/screens/home-checkpoint-simulate/checkpoint-model';
import {
  buildItem,
  valuesFromItem,
  withPay,
  withType,
} from '../../../../src/ui/screens/items-table-closing/item-form-model';
import { buildTableView } from '../../../../src/ui/screens/items-table-closing/table-model';

const arrived = (d: BudgetData, date: string) =>
  confirmArrival(d, { arrival: { incomeId: 'salary', month: '2026-12', date }, inBalance: false });
const january = (d: BudgetData, today: string) => {
  const v = buildTableView(d, today, 1, '2027-01');
  const status = (id: string) =>
    v.blocks.flatMap((b) => b.rows).find((r) => r.id === id)!.statuses[0];
  return { left: v.left[0], gap: v.gaps[0], kept: v.kept[0], opening: v.openings[0]!, status };
};

describe('the table with an income without a fixed day', () => {
  it('shows a pay that came early in its month, which leaves what the home screen says', () => {
    const d = arrived(varyingPayBudget(), PAY_OPEN_DAY);
    const month = january(d, PAY_OPEN_DAY);
    expect(month.left).toBe(livingNow(d, PAY_OPEN_DAY)!.left);
    expect(month.opening).toMatchObject({ value: 34000, ahead: 131000 });
    expect(month.status('salary')).toBe('actual');
    expect(month.status('rent')).toBe('actual');
  });

  it('follows the last balance, like the home screen, and shows what the lines do not explain', () => {
    const paid = arrived(varyingPayBudget(), PAY_OPEN_DAY);
    const before = january(paid, PAY_OPEN_DAY);
    expect([before.gap, before.kept]).toEqual([0, 0]);
    const on = (date: string, amount: number): BudgetData => ({
      ...paid,
      checkpoints: [...paid.checkpoints, { id: 'cp-new', date, amount }],
    });
    const day = '2026-12-30';
    const expected = balanceAt(paid, day);
    for (const gap of [-4500, 106300]) {
      const d = on(day, expected + gap);
      // The opening is typed: the gap cannot be spread before it.
      d.checkpoints.push({
        id: 'cp-open',
        date: '2026-12-28',
        amount: balanceAt(paid, '2026-12-28'),
      });
      const month = january(d, day);
      expect(month.gap).toBe(gap);
      expect(month.left).toBe(livingNow(d, day)!.left);
      expect(month.left).toBe(before.left! + gap);
    }
  });

  it('sets the minimum balance aside, like the home screen', () => {
    const base = arrived(varyingPayBudget(), PAY_OPEN_DAY);
    const d = { ...base, budget: { ...base.budget, minBalance: 10000 } };
    const month = january(d, PAY_OPEN_DAY);
    expect(month.kept).toBe(10000);
    expect(month.left).toBe(livingNow(d, PAY_OPEN_DAY)!.left);
  });

  it('a late pay stays planned', () => {
    const month = january(varyingPayBudget(), PAY_LATE_DAY);
    expect(month.status('salary')).toBe('planned');
    expect(month.status('rent')).toBe('planned');
  });

  it('says on which day the pay arrived, in the month it belongs to', () => {
    const d = arrived(varyingPayBudget(), '2026-12-23');
    const salary = (month: string, count = 1) =>
      buildTableView(d, PAY_OPEN_DAY, count, month)
        .blocks.flatMap((b) => b.rows)
        .find((r) => r.id === 'salary')!.sub;
    expect(salary('2027-01')).toMatchObject({ kind: 'arrived', date: '2026-12-23' });
    expect(salary('2027-02').kind).toBe('range');
    expect(salary('2027-01', 12).kind).toBe('range');
  });

  it('says when each row is paid', () => {
    const rows = buildTableView(varyingPayBudget(), PAY_OPEN_DAY).blocks.flatMap((b) => b.rows);
    expect(rows.find((r) => r.id === 'salary')!.sub).toMatchObject({
      kind: 'range',
      from: 27,
      day: 31,
    });
    expect(rows.find((r) => r.id === 'rent')!.sub).toMatchObject({ kind: 'pay', salary: true });
  });
});

describe('a balance typed without a word on the pay', () => {
  it('does not make a late pay pass for received', () => {
    const { data } = applyCheckpoint(varyingPayBudget(), { date: PAY_LATE_DAY, amount: 20000 });
    expect(livingNow(data, PAY_LATE_DAY)).toMatchObject({ late: true, left: 20000 });
  });

  it('says it arrived when it is not among the missing operations', () => {
    const { data } = applyCheckpoint(varyingPayBudget(), {
      date: PAY_OPEN_DAY,
      amount: 165000,
      pending: [],
    });
    expect(data.arrivals).toHaveLength(1);
    expect(livingNow(data, PAY_OPEN_DAY)!.left).toBe(155500);
  });
});

describe('the item form', () => {
  it('pays an item with an income, and gives it back the day it had', () => {
    const d = varyingPayBudget();
    const internet = valuesFromItem(d.items.find((i) => i.id === 'internet')!);
    const linked = withPay(internet, d.incomes[0]);
    expect(buildItem(linked, 'internet')).toMatchObject({ payWith: 'salary', dayOfMonth: 12 });
    expect(buildItem(withPay(linked, undefined), 'internet').payWith).toBeUndefined();
    expect(withType(linked, 'one-off').payWith).toBeUndefined();
  });
});
