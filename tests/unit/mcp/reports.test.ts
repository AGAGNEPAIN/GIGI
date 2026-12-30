import { describe, expect, it } from 'vitest';
import { dayAt } from '../../../mcp/app';
import { balances, months, operations, overview, plan, purchase } from '../../../mcp/reports';
import { FICTIONAL_TODAY as TODAY, fictionalBudget } from '../../../src/demo/fiction';
import { livingNow, simulate } from '../../../src/engine';
import { buildTableView } from '../../../src/ui/screens/items-table-closing/table-model';

const d = fictionalBudget();

describe('what the tools answer', () => {
  it('says the same as the home screen', () => {
    const now = livingNow(d, TODAY)!;
    const o = overview(d, TODAY);
    expect(o.leftToLive).toBe(Math.floor(now.left / 100));
    expect(o.perDay).toBe(Math.floor(now.left / now.days / 100));
    expect(o.lastBalance).toEqual({ date: '2026-11-15', amount: 1200, ageInDays: 13 });
    expect(o.nextMonths).toHaveLength(12);
  });

  it('says the same as the table', () => {
    const view = buildTableView(d, TODAY, 3);
    const { months: list } = months(d, TODAY, undefined, 3);
    list.forEach((m, i) => {
      expect(m.month).toBe(view.columns[i]!.month);
      expect(m.leftToLive).toBe(Math.floor(view.left[i]! / 100));
      const total = (block: string) =>
        m.lines.filter((l) => l.block === block).reduce((sum, l) => sum + l.amount, 0);
      expect(total('charge')).toBe(m.charges);
      expect(total('income')).toBe(m.income);
    });
    expect(months(d, TODAY, '2027-03', 1).months.map((m) => m.month)).toEqual(['2027-03']);
  });

  it('lists the plan without the items older versions left', () => {
    const p = plan(d, TODAY);
    expect(p.items.map((i) => i.label)).not.toContain('Courses');
    expect(p.items[0]).toMatchObject({
      label: 'Loyer ou crédit',
      type: 'charge',
      category: 'Logement',
      amount: 800,
      every: 'monthly',
      dayOfMonth: 5,
    });
    expect(p.incomes).toMatchObject([{ label: 'Salaire', type: 'main', amount: 2400 }]);
  });

  it('gives the amount in force, and the ones to come', () => {
    const [rent, ...others] = d.items;
    const raised = {
      ...d,
      items: [
        {
          ...rent!,
          versions: [...rent!.versions, { effectiveFrom: '2027-01-01', amount: 82050 }],
        },
        ...others,
      ],
    };
    expect(plan(raised, TODAY).items[0]).toMatchObject({
      amount: 800,
      laterAmounts: [{ from: '2027-01-01', amount: 820.5 }],
    });
  });

  it('lists operations with their sign, both days included', () => {
    expect(operations(d, TODAY, '2026-12-05', '2026-12-10').operations).toEqual([
      { label: 'Loyer ou crédit', date: '2026-12-05', amount: -800, kind: 'expense' },
      { label: 'Électricité', date: '2026-12-10', amount: -90, kind: 'expense' },
    ]);
  });

  it('lists the latest balances first', () => {
    expect(balances(d, 1)).toMatchObject({
      balances: [{ date: '2026-11-15', amount: 1200 }],
      total: 2,
    });
  });

  it('gives the verdict of the simulator', () => {
    for (const amount of [50, 100_000]) {
      const p = purchase(d, TODAY, { amount, mode: 'once' });
      const verdict = simulate(
        d,
        { amount: amount * 100, date: TODAY, mode: 'once' },
        TODAY,
      )!.verdict;
      expect(p.affordable).toBe(verdict === 'yes');
    }
    const most = purchase(d, TODAY, { amount: 1, mode: 'once' }).mostAffordableThatDay!;
    expect(purchase(d, TODAY, { amount: most, mode: 'once' }).affordable).toBe(true);
    expect(purchase(d, TODAY, { amount: most + 1, mode: 'once' }).affordable).toBe(false);
  });

  it('refuses to compute without a balance', () => {
    expect(() => overview({ ...d, checkpoints: [] }, TODAY)).toThrow('No bank balance');
  });

  it('lives in the time of its users', () => {
    expect(dayAt(Date.parse('2026-12-30T22:59:00Z'))).toBe('2026-12-30');
    expect(dayAt(Date.parse('2026-12-30T23:01:00Z'))).toBe('2026-12-31');
  });
});
