import {
  amountAt,
  asOf,
  diffDays,
  expectedPay,
  livingNow,
  maxAffordableAmount,
  monthOn,
  monthsAhead,
  occurrencesBetween,
  payOf,
  purchaseAdvice,
  simulate,
  simulationEnd,
  varies,
  type BudgetData,
  type Day,
  type LivingChange,
  type Month,
  type Operation,
  type Purchase,
  type Schedule,
} from '../src/engine';
import { wholeUnits } from '../src/ui/screens/home-checkpoint-simulate/money-text';
import { buildTableView } from '../src/ui/screens/items-table-closing/table-model';

/**
 * What the tools answer. The figures come from the same functions as the screens of the app, so that an
 * assistant and the app never disagree. Amounts leave in currency units (12.5), not in cents.
 */

/** Something the user can do about it, said to the assistant. */
export class ReportError extends Error {}

const amounts = (d: BudgetData) => {
  const { exponent } = d.budget.currency;
  const unit = 10 ** exponent;
  return {
    exact: (units: number) => units / unit + 0,
    /** Rounded down to whole units, like the figures "left to live on" of the app. */
    whole: (units: number) => wholeUnits(units, exponent) / unit + 0,
    toUnits: (amount: number) => Math.round(amount * unit),
  };
};

const NO_BALANCE = 'No bank balance was entered in GIGI yet: nothing can be computed without one.';

const livingOf = (d: BudgetData, today: Day) => {
  const now = livingNow(d, today);
  if (!now) throw new ReportError(NO_BALANCE);
  return now;
};

/** The home screen, and the months after the next pay. */
export function overview(d: BudgetData, today: Day) {
  const { exact, whole } = amounts(d);
  const now = livingOf(d, today);
  const pay = expectedPay(d, today);
  const row = (o: Operation) => ({
    label: o.label,
    date: o.date,
    amount: exact(o.amount),
    kind: o.nature,
    ...(o.waits ? { payableAnyDay: true } : {}),
    ...(o.arrived ? { alreadyHappened: true } : {}),
  });
  return {
    today,
    currency: d.budget.currency.code,
    month: now.month,
    leftToLive: whole(now.left),
    ...(now.late ? {} : { perDay: Math.max(0, whole(now.left / now.days)), days: now.days }),
    until: now.until,
    lastBalance: {
      date: now.balance.date,
      amount: exact(now.balance.amount),
      ageInDays: Math.max(0, diffDays(now.balance.date, today)),
    },
    minimumToKeep: exact(d.budget.minBalance),
    nextPay:
      now.nextIncome === undefined
        ? null
        : {
            date: now.nextIncome,
            late: now.late,
            ...(pay && pay.due === now.nextDue
              ? { label: pay.label, amount: exact(pay.amount), earliest: pay.earliest }
              : {}),
          },
    beforeNextPay: {
      income: exact(now.income),
      charges: exact(now.charges),
      savings: exact(now.savings),
      operations: now.operations.map(row),
      afterTheLowestPoint: now.later.map(row),
    },
    nextMonths: monthsAhead(d, now).map((m) => ({
      month: m.month,
      income: exact(m.income),
      charges: exact(m.charges),
      savings: exact(m.savings),
      leftToLive: whole(m.left),
    })),
  };
}

export const MAX_MONTHS = 24;

/** The monthly table. */
export function months(d: BudgetData, today: Day, from: Month | undefined, count: number) {
  const { exact, whole } = amounts(d);
  const first = from ?? monthOn(asOf(d, today), today);
  const view = buildTableView(d, today, Math.min(count, MAX_MONTHS), first);
  return {
    currency: d.budget.currency.code,
    months: view.columns.map((column, i) => ({
      month: column.month,
      status: column.status,
      start: column.start.date,
      end: column.end.date,
      ...(column.start.estimated || column.end.estimated ? { datesEstimated: true } : {}),
      openingBalance:
        view.openings[i]!.value === undefined ? null : exact(view.openings[i]!.value!),
      income: exact(view.incomes[i]!),
      charges: exact(view.charges[i]!),
      savings: exact(view.savings[i]!),
      dayToDaySpending: exact(0 - view.gaps[i]!),
      leftToLive: whole(view.left[i]!),
      lines: view.blocks.flatMap((block) =>
        block.rows
          .filter((r) => r.values[i] !== 0)
          .map((r) => ({
            label: r.special === 'reimbursement' ? `Remboursement · ${r.of}` : r.label,
            block: block.id === 'fixed' ? 'charge' : block.id,
            ...(r.category ? { category: r.category } : {}),
            amount: exact(r.values[i]!),
            status: r.statuses[i],
          })),
      ),
    })),
  };
}

/** Everything planned: charges, savings, incomes. */
export function plan(d: BudgetData, today: Day) {
  const { exact } = amounts(d);
  const schedule = (s: Schedule) => {
    const day = today < s.start ? s.start : today;
    return {
      amount: exact(amountAt(s.versions, day)),
      every: s.periodicity === 'every-n-months' ? `${s.n} months` : s.periodicity,
      start: s.start,
      ...(s.end ? { end: s.end, ...(s.end < today ? { ended: true } : {}) } : {}),
      ...(s.versions.some((v) => v.effectiveFrom > day)
        ? {
            laterAmounts: s.versions
              .filter((v) => v.effectiveFrom > day)
              .map((v) => ({ from: v.effectiveFrom, amount: exact(v.amount) })),
          }
        : {}),
    };
  };
  return {
    currency: d.budget.currency.code,
    // Kept from older versions, and counted nowhere.
    items: d.items
      .filter((i) => i.type !== 'variable')
      .map((i) => {
        const pay = payOf(d, i);
        return {
          label: i.label,
          type: i.type === 'savings' ? 'savings' : 'charge',
          ...(i.category.trim() ? { category: i.category.trim() } : {}),
          ...schedule(i),
          ...(pay ? { paidWhenArrives: pay.label } : { dayOfMonth: i.dayOfMonth }),
          ...(i.spread ? { installments: i.spread.installments, amountIsTheTotal: true } : {}),
          ...(i.sharing
            ? {
                sharedWith: {
                  person: i.sharing.person,
                  theirSharePercent: i.sharing.rateBp / 100,
                  start: i.sharing.start,
                  ...(i.sharing.end ? { end: i.sharing.end } : {}),
                },
              }
            : {}),
          ...(i.goal === undefined ? {} : { savingsGoal: exact(i.goal) }),
        };
      }),
    incomes: d.incomes.map((i) => ({
      label: i.label,
      type: i.type === 'base' ? 'main' : i.type,
      ...schedule(i),
      ...(varies(i)
        ? { arrivesBetweenDays: [i.earliestDay, i.dayOfMonth] }
        : { dayOfMonth: i.dayOfMonth }),
    })),
  };
}

export const MAX_DAYS = 366;

/** The dated operations between two days. */
export function operations(d: BudgetData, today: Day, from: Day, to: Day) {
  if (from > to) throw new ReportError('`from` must not be after `to`.');
  if (diffDays(from, to) > MAX_DAYS)
    throw new ReportError(`Ask for ${MAX_DAYS} days at most, or use get_months.`);
  const { exact } = amounts(d);
  const labels = new Map([...d.items, ...d.incomes].map((x) => [x.id, x.label]));
  const rows = occurrencesBetween(asOf(d, today), from, to)
    .filter((o) => o.amount !== 0)
    .map((o) => ({
      label: labels.get(o.itemId) ?? o.itemId,
      date: o.date,
      amount: exact(o.nature === 'income' || o.nature === 'reimbursement' ? o.amount : -o.amount),
      kind: o.nature,
      ...(o.waits ? { payableAnyDay: true } : {}),
    }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { currency: d.budget.currency.code, from, to, operations: rows };
}

/** The balances the user entered, latest first. */
export function balances(d: BudgetData, count: number) {
  const { exact } = amounts(d);
  return {
    currency: d.budget.currency.code,
    balances: [...d.checkpoints]
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, count)
      .map((c) => ({ date: c.date, amount: exact(c.amount) })),
    total: d.checkpoints.length,
  };
}

export interface PurchaseQuestion {
  amount: number;
  date?: Day;
  mode: Purchase['mode'];
  installments?: number;
}

/** "Can I afford it?" Nothing is saved. */
export function purchase(d: BudgetData, today: Day, q: PurchaseQuestion) {
  const { exact, whole, toUnits } = amounts(d);
  livingOf(d, today);
  const asked: Purchase = {
    amount: toUnits(q.amount),
    date: q.date ?? today,
    mode: q.mode,
    ...(q.mode === 'spread' ? { installments: q.installments ?? 3 } : {}),
  };
  if (asked.amount <= 0) throw new ReportError('The amount must be at least one cent.');
  const result = simulate(d, asked, today);
  if (!result)
    throw new ReportError(
      `Nothing is known after ${simulationEnd(d, today)}: pick an earlier day.`,
    );
  const change = (c: LivingChange) => ({
    leftToLiveBefore: whole(c.before),
    leftToLiveAfter: whole(c.after),
    cost: exact(c.cost),
  });
  const most = q.mode === 'once' ? maxAffordableAmount(d, asked.date, today) : undefined;
  return {
    currency: d.budget.currency.code,
    affordable: result.verdict === 'yes',
    countedOn: result.effectiveDate,
    ...(result.current ? { beforeNextPay: change(result.current) } : {}),
    monthsAfter: result.months.map((m) => ({ month: m.month, ...change(m) })),
    ...(q.mode === 'once' ? { mostAffordableThatDay: most === undefined ? 0 : whole(most) } : {}),
    alternatives: purchaseAdvice(d, asked, today).map((a) =>
      a.kind === 'later'
        ? { kind: 'buy-later', date: a.date }
        : { kind: 'pay-in-installments', installments: a.installments },
    ),
  };
}
