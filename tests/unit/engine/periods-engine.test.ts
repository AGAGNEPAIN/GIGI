import { describe, expect, it } from 'vitest';
import {
  balanceAt,
  closeMonth,
  curve,
  flowBetween,
  monthlyTable,
  monthSummary,
  occurrencesBetween,
  periodEnd,
  periodsBetween,
  periodStart,
  project,
  riskyMonths,
  todayView,
  type BudgetData,
} from '../../../src/engine';
import { simulationEnd } from '../../../src/engine/simulation-from';
import { cents, cp, empty, income, item } from './fixtures';

/** Salary on the 31st, month start day 31, 200 EUR on 29 Nov 2026 (the day before the November salary). */
function salaryOn31(startDay = 31): BudgetData {
  const d = empty({
    incomes: [income('salary', cents(2700), 31)],
    items: [item('rent', 'Rent', 'recurring', cents(800), { dayOfMonth: 5 })],
    checkpoints: [cp('c1', '2026-11-29', cents(200))],
  });
  return { ...d, budget: { ...d.budget, periodStartDay: startDay } };
}

/** A richer budget: dated, variable (with a shared part), quarterly and spread items, two incomes. */
function rich(startDay: number): BudgetData {
  const d = empty({
    incomes: [income('salary', cents(2700), 31), income('side', cents(300), 12, { type: 'bonus' })],
    items: [
      item('rent', 'Rent', 'recurring', cents(800), { dayOfMonth: 5 }),
      item('groceries', 'Groceries', 'variable', cents(310)),
      item('fuel', 'Fuel', 'variable', cents(61), {
        sharing: { person: 'Ana', rateBp: 5000, start: '2026-01-01' },
      }),
      item('tax', 'Tax', 'recurring', cents(300), { dayOfMonth: 31, periodicity: 'quarterly' }),
      item('tv', 'TV', 'recurring', cents(1000), {
        dayOfMonth: 20,
        start: '2026-03-20',
        spread: { installments: 10 },
      }),
      item('save', 'Savings', 'savings', cents(100), { dayOfMonth: 1 }),
    ],
    checkpoints: [cp('c1', '2026-02-10', cents(1500))],
  });
  return { ...d, budget: { ...d.budget, periodStartDay: startDay } };
}

describe('user case: salary on the 31st, month starts on the 31st', () => {
  it('the end-of-period balance is the balance before the salary', () => {
    const view = todayView(salaryOn31(), '2026-11-29')!;
    expect(view.endOfMonth).toEqual({ date: '2026-11-29', balance: cents(200) });
    expect(view.nextIncome).toBe('2026-11-30');
  });

  it('with the start day at 1 the same data shows the balance including the salary', () => {
    const view = todayView(salaryOn31(1), '2026-11-29')!;
    expect(view.endOfMonth.date).toBe('2026-11-30');
    expect(view.endOfMonth.balance).toBe(cents(200) + cents(2700));
  });

  it('the next period runs 30 Nov to 30 Dec with the salary of 30 Nov inside it', () => {
    const d = salaryOn31();
    expect([periodStart('2026-12', 31), periodEnd('2026-12', 31)]).toEqual([
      '2026-11-30',
      '2026-12-30',
    ]);
    const occ = occurrencesBetween(d, periodStart('2026-12', 31), periodEnd('2026-12', 31));
    expect(occ.filter((o) => o.nature === 'income').map((o) => o.date)).toEqual(['2026-11-30']);
    const s = monthSummary(d, '2026-12').planned;
    expect(s.income).toBe(cents(2700));
    expect(s.opening).toBe(cents(200));
    expect(s.closingBalance).toBe(balanceAt(d, '2026-12-30'));
    expect(s.closingBalance).toBe(cents(200 + 2700 - 800));
  });

  it("today's view moves to the next period once the day has come", () => {
    const view = todayView(salaryOn31(), '2026-11-30')!;
    expect(view.endOfMonth.date).toBe('2026-12-30');
  });
});

describe('periods in the engine (start day > 1)', () => {
  const days = [2, 15, 25, 28, 30, 31];

  it('the per-period flows add up to the total flow', () => {
    for (const s of days) {
      const d = rich(s);
      const labels = periodsBetween('2026-03-01', '2027-06-30', s);
      const from = periodStart(labels[0]!, s);
      const to = periodEnd(labels.at(-1)!, s);
      let income = 0;
      let expenses = 0;
      let savings = 0;
      for (const m of labels) {
        const p = monthSummary(d, m).planned;
        income += p.income;
        expenses += p.fixedCharges + p.variableSpending;
        savings += p.savings;
      }
      const flow = flowBetween(d, addDay(from, -1), to);
      expect({ income, expenses, savings }, `start day ${s}`).toEqual({
        income: flow.income,
        expenses: flow.expenses,
        savings: flow.savings,
      });
    }
  });

  it('monthSummary and monthlyTable agree with the curve at the period end', () => {
    for (const s of days) {
      const d = rich(s);
      const labels = periodsBetween('2026-04-01', '2027-03-31', s);
      const c = project(d, periodEnd(labels.at(-1)!, s));
      const at = (day: string) => c.find((p) => p.date === day)!.balance;
      const table = monthlyTable(d, labels[0]!, labels.length);
      labels.forEach((m, i) => {
        const p = monthSummary(d, m).planned;
        expect(p.closingBalance, `${s} ${m}`).toBe(at(periodEnd(m, s)));
        expect(p.opening, `${s} ${m}`).toBe(at(addDay(periodStart(m, s), -1)));
        expect(table.months[i]!.summary.closingBalance).toBe(p.closingBalance);
      });
    }
  });

  it('the curve covers whole periods and the horizon ends on a period end', () => {
    const d = rich(31);
    const c = curve(d, 3);
    expect(c[0]!.date).toBe('2026-02-10');
    // Anchor on 10 Feb 2026: period 2026-02 ends 27 Feb; three periods end on 2026-04-29.
    expect(c.at(-1)!.date).toBe('2026-04-29');
    expect(simulationEnd(d, 3)).toBe('2026-04-29');
  });

  it('risky periods are grouped by period', () => {
    const d = salaryOn31();
    const points = project(d, '2027-01-30');
    const risky = riskyMonths(
      points.map((p) => ({ ...p, balance: p.date === '2026-11-30' ? -1 : p.balance })),
      0,
      31,
    );
    // 30 Nov belongs to period 2026-12 when the start day is 31 (and to 2026-11 with the calendar month).
    expect(risky.map((r) => r.month)).toEqual(['2026-12']);
    expect(riskyMonths([{ date: '2026-11-30', balance: -1 }], 0).map((r) => r.month)).toEqual([
      '2026-11',
    ]);
  });

  it('a closed period stays immutable', () => {
    const base = rich(31);
    const closed = closeMonth(base, '2026-05');
    const frozen = monthSummary(closed, '2026-05');
    const changed: BudgetData = {
      ...closed,
      items: closed.items.map((i) =>
        i.id === 'rent'
          ? { ...i, versions: [{ effectiveFrom: '2026-01-01', amount: cents(5000) }] }
          : i,
      ),
    };
    expect(monthSummary(changed, '2026-05')).toEqual(frozen);
    // The curve is re-based on the frozen closing balance on the period end (30 May: 31 May is the next period's first day).
    expect(balanceAt(changed, periodEnd('2026-05', 31))).toBe(frozen.actual.closingBalance);
    const c = project(changed, '2026-06-29');
    expect(c.find((p) => p.date === '2026-05-30')!.balance).toBe(frozen.actual.closingBalance);
    expect(monthlyTable(changed, '2026-05', 1).months[0]!.status).toBe('closed');
  });

  it('changing the start day moves the cuts, not the balances', () => {
    // Variable budgets apart: they are spread over the days of the budget month (see below).
    const dated = (startDay: number): BudgetData => {
      const d = rich(startDay);
      return { ...d, items: d.items.filter((i) => i.type !== 'variable') };
    };
    const a = dated(1);
    const b = dated(31);
    // The balance on a given day does not depend on how months are cut...
    expect(balanceAt(a, '2026-06-29')).toBe(balanceAt(b, '2026-06-29'));
    // ...but the figures of "the month" do.
    expect(monthSummary(a, '2026-06').planned.closingBalance).toBe(balanceAt(a, '2026-06-30'));
    expect(monthSummary(b, '2026-06').planned.closingBalance).toBe(balanceAt(b, '2026-06-29'));
    expect(todayView(a, '2026-06-10')!.endOfMonth.date).toBe('2026-06-30');
    expect(todayView(b, '2026-06-10')!.endOfMonth.date).toBe('2026-06-29');
  });

  it('a variable budget is the same every month, whatever the start day and the number of days', () => {
    for (const s of [1, ...days]) {
      const d = rich(s);
      const { lines } = monthlyTable(d, '2026-02', 14);
      const values = (id: string) => lines.find((l) => l.id === id)!.values;
      expect(values('groceries'), `start day ${s}`).toEqual(Array(14).fill(cents(310)));
      expect(values('fuel'), `start day ${s}`).toEqual(Array(14).fill(cents(61)));
      expect(values('reimbursement:fuel'), `start day ${s}`).toEqual(Array(14).fill(cents(30.5)));
      expect(monthSummary(d, '2026-06').planned.variableSpending).toBe(cents(310 + 61));
      // The curve spends exactly that budget over the period.
      const only = { ...d, incomes: [], items: d.items.filter((i) => i.id === 'groceries') };
      const before = addDay(periodStart('2026-06', s), -1);
      expect(flowBetween(only, before, periodEnd('2026-06', s)).expenses).toBe(cents(310));
    }
  });

  it('a variable budget starts and ends whole with its calendar months, or with the period', () => {
    const table = (start: string, end?: string) => {
      const d = rich(29);
      const items = [item('food', 'Food', 'variable', cents(310), { start, end })];
      const line = monthlyTable({ ...d, items }, '2026-11', 5).lines.find((l) => l.id === 'food');
      return line?.values.map((v) => v / 100) ?? [];
    };
    // Period 2027-01 = 29 Dec to 28 Jan.
    expect(table('2027-01-01')).toEqual([0, 0, 310, 310, 310]);
    expect(table('2026-12-29')).toEqual([0, 0, 310, 310, 310]);
    expect(table('2026-01-01', '2027-01-31')).toEqual([310, 310, 310, 0, 0]);
    expect(table('2026-01-01', '2027-01-28')).toEqual([310, 310, 310, 0, 0]);
    // In the middle of a month only the active days count (18 to 28 Jan: 11 days of 31).
    expect(table('2027-01-18')).toEqual([0, 0, 110, 310, 310]);
    expect(table('2026-01-01', '2027-01-07')).toEqual([310, 310, 100, 0, 0]);
  });

  it('a new variable amount applies to the whole month it starts in', () => {
    const d = rich(29);
    const food = item('food', 'Food', 'variable', cents(100), {
      versions: [
        { effectiveFrom: '2026-01-01', amount: cents(100) },
        { effectiveFrom: '2027-01-01', amount: cents(150) },
      ],
    });
    const { lines } = monthlyTable({ ...d, items: [food] }, '2026-12', 3);
    expect(lines.find((l) => l.id === 'food')!.values).toEqual([
      cents(100),
      cents(150),
      cents(150),
    ]);
  });
});

function addDay(day: string, n: number): string {
  const [y, m, dd] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10);
}
