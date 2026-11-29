import { describe, expect, it } from 'vitest';
import { flowBetween, occurrencesBetween, type BudgetData } from '../../../src/engine';
import { cents, empty, income, item } from './fixtures';

const of = (d: BudgetData, itemId: string, to = '2027-12-31') =>
  occurrencesBetween(d, '2026-01-01', to).filter((o) => o.itemId === itemId);

describe('recurrence (F2)', () => {
  it('monthly: the day is clamped to the end of the month', () => {
    const d = empty({ items: [item('p', 'P', 'recurring', cents(10), { dayOfMonth: 31 })] });
    expect(of(d, 'p', '2026-04-30').map((o) => o.date)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
  });
  it('quarterly, yearly and every n months', () => {
    const base = { dayOfMonth: 10, start: '2026-02-10' };
    const q = empty({
      items: [item('p', 'P', 'recurring', cents(1), { ...base, periodicity: 'quarterly' })],
    });
    expect(of(q, 'p', '2026-12-31').map((o) => o.month)).toEqual([
      '2026-02',
      '2026-05',
      '2026-08',
      '2026-11',
    ]);
    const y = empty({
      items: [item('p', 'P', 'recurring', cents(1), { ...base, periodicity: 'yearly' })],
    });
    expect(of(y, 'p').map((o) => o.month)).toEqual(['2026-02', '2027-02']);
    const n = empty({
      items: [
        item('p', 'P', 'recurring', cents(1), { ...base, periodicity: 'every-n-months', n: 4 }),
      ],
    });
    expect(of(n, 'p', '2026-12-31').map((o) => o.month)).toEqual(['2026-02', '2026-06', '2026-10']);
  });
  it('one-off: a single occurrence on its date', () => {
    const d = empty({ items: [item('p', 'P', 'one-off', cents(350), { start: '2026-12-20' })] });
    expect(of(d, 'p').map((o) => [o.date, o.amount])).toEqual([['2026-12-20', cents(350)]]);
  });
  it('start and end dates are respected to the day', () => {
    const d = empty({
      items: [
        item('p', 'P', 'recurring', cents(5), {
          dayOfMonth: 15,
          start: '2026-03-16',
          end: '2026-06-15',
        }),
      ],
    });
    expect(of(d, 'p').map((o) => o.date)).toEqual(['2026-04-15', '2026-05-15', '2026-06-15']);
  });
  it('amount change on a date leaves the past untouched', () => {
    const d = empty({
      items: [
        item('rent', 'Rent', 'recurring', cents(800), {
          dayOfMonth: 5,
          versions: [
            { effectiveFrom: '2026-01-01', amount: cents(800) },
            { effectiveFrom: '2027-03-01', amount: cents(950) },
          ],
        }),
      ],
    });
    const o = of(d, 'rent', '2027-04-30');
    expect(o.find((x) => x.month === '2027-02')!.amount).toBe(cents(800));
    expect(o.find((x) => x.month === '2027-03')!.amount).toBe(cents(950));
    expect(o.find((x) => x.month === '2026-06')!.amount).toBe(cents(800));
  });
  it('spread: the total is split over n installments without losing a cent', () => {
    const d = empty({
      items: [
        item('tax', 'Tax', 'recurring', 120001, {
          dayOfMonth: 10,
          start: '2026-03-10',
          spread: { installments: 10 },
        }),
      ],
    });
    const o = of(d, 'tax');
    expect(o).toHaveLength(10);
    expect(o.reduce((s, x) => s + x.amount, 0)).toBe(120001);
    expect(o[0]!.month).toBe('2026-03');
    expect(o[9]!.month).toBe('2026-12');
  });
  it('variable: one envelope per month, no date', () => {
    const d = empty({ items: [item('groceries', 'Groceries', 'variable', cents(250))] });
    const o = of(d, 'groceries', '2026-03-31');
    expect(o).toHaveLength(3);
    expect(o.every((x) => x.date === undefined && x.amount === cents(250))).toBe(true);
  });
  it('sharing: expected reimbursement, prudent rounding, bounded by the sharing dates', () => {
    const d = empty({
      items: [
        item('p', 'P', 'recurring', 10001, {
          dayOfMonth: 5,
          sharing: { person: 'Alex', rateBp: 5000, start: '2026-02-01', end: '2026-03-31' },
        }),
      ],
    });
    const r = occurrencesBetween(d, '2026-01-01', '2026-06-30').filter(
      (o) => o.nature === 'reimbursement',
    );
    expect(r.map((o) => [o.month, o.amount])).toEqual([
      ['2026-02', 5000],
      ['2026-03', 5000],
    ]);
  });
  it('incomes: several sources; flow between two dates excludes the lower bound and includes the upper', () => {
    const d = empty({
      incomes: [
        income('salary', cents(2400), 28),
        income('bonus', cents(500), 10, {
          type: 'bonus',
          periodicity: 'yearly',
          start: '2026-06-10',
        }),
      ],
    });
    expect(flowBetween(d, '2026-06-09', '2026-06-28').income).toBe(cents(2900));
    expect(flowBetween(d, '2026-06-10', '2026-06-28').income).toBe(cents(2400));
  });
  it('variable: only the share of the remaining days counts', () => {
    const d = empty({ items: [item('fuel', 'Fuel', 'variable', cents(60))] });
    // 15 days (16 to 30 Nov) out of 30: 60 / 30 = 2 per day
    expect(flowBetween(d, '2026-11-15', '2026-11-30').expenses).toBe(cents(30));
  });
});

describe('variable items active for part of a month', () => {
  it('an item ending mid-month only counts for its active days', () => {
    const d = empty({
      items: [item('fuel', 'Fuel', 'variable', cents(60), { end: '2026-11-15' })],
    });
    expect(flowBetween(d, '2026-10-31', '2026-11-30').expenses).toBe(cents(30));
    expect(flowBetween(d, '2026-11-15', '2026-11-30').expenses).toBe(0);
  });
  it('an item starting mid-month only counts from its start day', () => {
    const d = empty({
      items: [item('fuel', 'Fuel', 'variable', cents(60), { start: '2026-11-16' })],
    });
    expect(flowBetween(d, '2026-10-31', '2026-11-30').expenses).toBe(cents(30));
  });
});
