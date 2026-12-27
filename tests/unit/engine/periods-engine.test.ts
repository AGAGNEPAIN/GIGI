import { describe, expect, it } from 'vitest';
import {
  balanceAt,
  closeMonth,
  flowBetween,
  monthlyTable,
  monthSummary,
  occurrencesBetween,
  periodEnd,
  periodsBetween,
  periodStart,
  type BudgetData,
} from '../../../src/engine';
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
        expenses += p.fixedCharges;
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

  it('monthSummary and monthlyTable agree with the balance at the period end', () => {
    for (const s of days) {
      const d = rich(s);
      const labels = periodsBetween('2026-04-01', '2027-03-31', s);
      const at = (day: string) => balanceAt(d, day);
      const table = monthlyTable(d, labels[0]!, labels.length);
      labels.forEach((m, i) => {
        const p = monthSummary(d, m).planned;
        expect(p.closingBalance, `${s} ${m}`).toBe(at(periodEnd(m, s)));
        expect(p.opening, `${s} ${m}`).toBe(at(addDay(periodStart(m, s), -1)));
        expect(table.months[i]!.summary.closingBalance).toBe(p.closingBalance);
      });
    }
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
    // 30 May: 31 May is the next period's first day.
    expect(balanceAt(changed, periodEnd('2026-05', 31))).toBe(frozen.actual.closingBalance);
    expect(monthlyTable(changed, '2026-05', 1).months[0]!.status).toBe('closed');
  });

  it('changing the start day moves the cuts, not the balances', () => {
    const a = rich(1);
    const b = rich(31);
    // The balance on a given day does not depend on how months are cut...
    expect(balanceAt(a, '2026-06-29')).toBe(balanceAt(b, '2026-06-29'));
    // ...but the figures of "the month" do.
    expect(monthSummary(a, '2026-06').planned.closingBalance).toBe(balanceAt(a, '2026-06-30'));
    expect(monthSummary(b, '2026-06').planned.closingBalance).toBe(balanceAt(b, '2026-06-29'));
  });
});

function addDay(day: string, n: number): string {
  const [y, m, dd] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10);
}
