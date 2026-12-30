import { withoutEvents } from './variants';
import { daysInMonth } from './dates';
import type { BudgetData } from './types';

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const PERIODICITIES = ['monthly', 'quarterly', 'yearly', 'every-n-months', 'one-off'];
const ITEM_TYPES = ['recurring', 'one-off', 'variable', 'savings'];
const INCOME_TYPES = ['base', 'bonus', 'one-off'];

type Rec = Record<string, unknown>;
const isObj = (x: unknown): x is Rec => typeof x === 'object' && x !== null && !Array.isArray(x);
const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x);
const isDay = (x: unknown): boolean => {
  if (typeof x !== 'string' || !DAY.test(x)) return false;
  const [y, m, d] = x.split('-').map(Number);
  return d! <= daysInMonth(y!, m!);
};
const isMonth = (x: unknown): boolean => typeof x === 'string' && MONTH.test(x);

function checkSchedule(r: Rec, path: string, issues: string[]): void {
  if (typeof r.id !== 'string' || r.id === '') issues.push(`${path}.id: non-empty string expected`);
  if (typeof r.label !== 'string') issues.push(`${path}.label: string expected`);
  if (!PERIODICITIES.includes(r.periodicity as string))
    issues.push(`${path}.periodicity: unknown value`);
  if (r.periodicity === 'every-n-months' && !(isInt(r.n) && r.n >= 1))
    issues.push(`${path}.n: integer >= 1 expected`);
  if (
    r.dayOfMonth !== undefined &&
    !(isInt(r.dayOfMonth) && r.dayOfMonth >= 1 && r.dayOfMonth <= 31)
  )
    issues.push(`${path}.dayOfMonth: integer 1..31 expected`);
  if (!isDay(r.start)) issues.push(`${path}.start: YYYY-MM-DD expected`);
  if (r.end !== undefined && !isDay(r.end)) issues.push(`${path}.end: YYYY-MM-DD expected`);
  if (!Array.isArray(r.versions) || r.versions.length === 0)
    issues.push(`${path}.versions: non-empty array expected`);
  else
    r.versions.forEach((v: unknown, i: number) => {
      if (!isObj(v) || !isDay(v.effectiveFrom) || !isInt(v.amount))
        issues.push(`${path}.versions[${i}]: { effectiveFrom, amount } expected`);
    });
}

/** Structural validation at the engine boundary (storage, backups, imports). An empty list means the data is valid. */
export function validateBudgetData(x: unknown): string[] {
  const issues: string[] = [];
  if (!isObj(x)) return ['data: object expected'];

  const b = x.budget;
  if (!isObj(b)) issues.push('budget: object expected');
  else {
    const c = b.currency;
    if (
      !isObj(c) ||
      typeof c.code !== 'string' ||
      !isInt(c.exponent) ||
      c.exponent < 0 ||
      c.exponent > 6
    )
      issues.push('budget.currency: { code, exponent } expected');
    if (!isMonth(b.startMonth)) issues.push('budget.startMonth: YYYY-MM expected');
    if (!(isInt(b.periodStartDay) && b.periodStartDay >= 1 && b.periodStartDay <= 31))
      issues.push('budget.periodStartDay: integer 1..31 expected');
    if (b.startsWithPay !== undefined && typeof b.startsWithPay !== 'boolean')
      issues.push('budget.startsWithPay: boolean expected');
    if (!isInt(b.minBalance)) issues.push('budget.minBalance: integer expected');
    if (!(isInt(b.overdraft) && b.overdraft >= 0))
      issues.push('budget.overdraft: integer >= 0 expected');
    if (typeof b.provisionEnabled !== 'boolean')
      issues.push('budget.provisionEnabled: boolean expected');
    if (b.untrackedMonthly !== undefined && !(isInt(b.untrackedMonthly) && b.untrackedMonthly >= 0))
      issues.push('budget.untrackedMonthly: integer >= 0 expected');
  }

  const arrays = ['items', 'incomes', 'checkpoints', 'closedMonths', 'events', 'actuals'] as const;
  for (const k of arrays) if (!Array.isArray(x[k])) issues.push(`${k}: array expected`);

  if (Array.isArray(x.items))
    x.items.forEach((p: unknown, i: number) => {
      const path = `items[${i}]`;
      if (!isObj(p)) return void issues.push(`${path}: object expected`);
      checkSchedule(p, path, issues);
      if (!ITEM_TYPES.includes(p.type as string)) issues.push(`${path}.type: unknown value`);
      if (p.payWith !== undefined && typeof p.payWith !== 'string')
        issues.push(`${path}.payWith: string expected`);
      if (typeof p.category !== 'string') issues.push(`${path}.category: string expected`);
      if (
        p.spread !== undefined &&
        !(
          isObj(p.spread) &&
          isInt(p.spread.installments) &&
          p.spread.installments >= 1 &&
          p.spread.installments <= 120
        )
      )
        issues.push(`${path}.spread.installments: integer 1..120 expected`);
      if (p.goal !== undefined && !(isInt(p.goal) && p.goal > 0))
        issues.push(`${path}.goal: integer > 0 expected`);
      if (p.fixedAmount !== undefined && typeof p.fixedAmount !== 'boolean')
        issues.push(`${path}.fixedAmount: boolean expected`);
      if (
        p.adjustments !== undefined &&
        !(
          Array.isArray(p.adjustments) &&
          p.adjustments.every(
            (a: unknown) => isObj(a) && isDay(a.date) && isInt(a.amount) && a.amount >= 0,
          )
        )
      )
        issues.push(`${path}.adjustments: [{ date, amount >= 0 }] expected`);
      if (p.sharing !== undefined) {
        const s = p.sharing;
        if (
          !isObj(s) ||
          typeof s.person !== 'string' ||
          !(isInt(s.rateBp) && s.rateBp >= 0 && s.rateBp <= 10000) ||
          !isDay(s.start) ||
          (s.end !== undefined && !isDay(s.end))
        )
          issues.push(`${path}.sharing: { person, rateBp 0..10000, start, end? } expected`);
      }
    });
  if (Array.isArray(x.incomes))
    x.incomes.forEach((p: unknown, i: number) => {
      const path = `incomes[${i}]`;
      if (!isObj(p)) return void issues.push(`${path}: object expected`);
      checkSchedule(p, path, issues);
      if (!INCOME_TYPES.includes(p.type as string)) issues.push(`${path}.type: unknown value`);
      if (
        p.earliestDay !== undefined &&
        !(isInt(p.earliestDay) && p.earliestDay >= 1 && p.earliestDay <= 31)
      )
        issues.push(`${path}.earliestDay: integer 1..31 expected`);
    });
  if (Array.isArray(x.checkpoints))
    x.checkpoints.forEach((p: unknown, i: number) => {
      if (!isObj(p) || typeof p.id !== 'string' || !isDay(p.date) || !isInt(p.amount))
        issues.push(`checkpoints[${i}]: { id, date, amount } expected`);
      else if (p.exceptional !== undefined && !(isInt(p.exceptional) && p.exceptional > 0))
        issues.push(`checkpoints[${i}].exceptional: integer > 0 expected`);
      else if (
        p.pending !== undefined &&
        !(
          Array.isArray(p.pending) &&
          p.pending.every((o: unknown) => isObj(o) && typeof o.itemId === 'string' && isDay(o.date))
        )
      )
        issues.push(`checkpoints[${i}].pending: [{ itemId, date }] expected`);
    });
  if (Array.isArray(x.closedMonths))
    x.closedMonths.forEach((m: unknown, i: number) => {
      if (
        !isObj(m) ||
        (m.closedDays !== undefined && !(isInt(m.closedDays) && m.closedDays >= 0)) ||
        (m.living !== undefined &&
          !(
            isObj(m.living) &&
            isInt(m.living.budget) &&
            m.living.budget >= 0 &&
            isInt(m.living.spent) &&
            m.living.spent >= 0
          )) ||
        !isMonth(m.month) ||
        !isObj(m.planned) ||
        !isObj(m.actual) ||
        !Array.isArray(m.lines) ||
        !isInt((m.actual as Rec).closingBalance)
      )
        issues.push(`closedMonths[${i}]: { month, planned, actual, lines, living? } expected`);
    });
  if (Array.isArray(x.events))
    x.events.forEach((e: unknown, i: number) => {
      if (
        !isObj(e) ||
        typeof e.id !== 'string' ||
        !isDay(e.date) ||
        !Array.isArray(e.activates) ||
        !Array.isArray(e.stops)
      )
        issues.push(`events[${i}]: { id, name, date, activates, stops } expected`);
    });
  if (Array.isArray(x.actuals))
    x.actuals.forEach((a: unknown, i: number) => {
      if (!isObj(a) || typeof a.itemId !== 'string' || !isMonth(a.month) || !isInt(a.amount))
        issues.push(`actuals[${i}]: { itemId, month, amount } expected`);
    });
  if (x.arrivals !== undefined && !Array.isArray(x.arrivals))
    issues.push('arrivals: array expected');
  if (Array.isArray(x.arrivals))
    x.arrivals.forEach((a: unknown, i: number) => {
      if (
        !isObj(a) ||
        typeof a.incomeId !== 'string' ||
        !isMonth(a.month) ||
        !isDay(a.date) ||
        (a.amount !== undefined && !(isInt(a.amount) && a.amount > 0)) ||
        (a.waiting !== undefined &&
          !(Array.isArray(a.waiting) && a.waiting.every((id: unknown) => typeof id === 'string')))
      )
        issues.push(`arrivals[${i}]: { incomeId, month, date, amount?, waiting? } expected`);
    });
  if (x.scenarios !== undefined && !Array.isArray(x.scenarios))
    issues.push('scenarios: array expected');
  checkReferences(x, issues);
  return issues;
}

/**
 * Valid data of an older version, as this one reads it: without events nor scenarios (the first data had no
 * `scenarios` field). Call it on data that `validateBudgetData` accepted.
 */
export function normalizeBudgetData(d: BudgetData): BudgetData {
  return withoutEvents(Array.isArray(d.scenarios) ? d : { ...d, scenarios: [] });
}

const SUMMARY_FIELDS = [
  'opening',
  'income',
  'fixedCharges',
  'variableSpending',
  'savings',
  'untracked',
  'closingBalance',
  'leftToLive',
];

function duplicates(list: unknown, key: string): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<unknown>();
  const dup: string[] = [];
  for (const e of list) {
    const k = isObj(e) ? e[key] : undefined;
    if (seen.has(k)) dup.push(String(k));
    seen.add(k);
  }
  return dup;
}

/** Cross-checks: unique ids, ids that point to real items, end after start, closed-month shapes. */
function checkReferences(x: Rec, issues: string[]): void {
  for (const k of ['items', 'incomes', 'checkpoints', 'events', 'scenarios'])
    for (const id of duplicates(x[k], 'id')) issues.push(`${k}: duplicate id ${id}`);
  for (const mo of duplicates(x.closedMonths, 'month'))
    issues.push(`closedMonths: duplicate month ${mo}`);
  const itemIds = new Set(Array.isArray(x.items) ? x.items.filter(isObj).map((p) => p.id) : []);
  for (const k of ['items', 'incomes']) {
    const list = x[k];
    if (Array.isArray(list))
      list.forEach((p: unknown, i: number) => {
        if (isObj(p) && isDay(p.start) && isDay(p.end) && (p.end as string) < (p.start as string))
          issues.push(`${k}[${i}]: end before start`);
      });
  }
  if (Array.isArray(x.events))
    x.events.forEach((e: unknown, i: number) => {
      if (!isObj(e)) return;
      if (typeof e.name !== 'string') issues.push(`events[${i}].name: string expected`);
      if (e.enabled !== undefined && typeof e.enabled !== 'boolean')
        issues.push(`events[${i}].enabled: boolean expected`);
      if (e.end !== undefined && !isDay(e.end))
        issues.push(`events[${i}].end: YYYY-MM-DD expected`);
      for (const f of ['activates', 'stops'] as const) {
        const ids = e[f];
        if (Array.isArray(ids))
          for (const id of ids)
            if (typeof id !== 'string' || !itemIds.has(id))
              issues.push(`events[${i}].${f}: unknown item ${String(id)}`);
      }
    });
  if (Array.isArray(x.scenarios))
    x.scenarios.forEach((sc: unknown, i: number) => {
      const path = `scenarios[${i}]`;
      if (!isObj(sc) || typeof sc.id !== 'string' || sc.id === '' || typeof sc.name !== 'string')
        return void issues.push(`${path}: { id, name, remove, changes } expected`);
      if (sc.id === 'current') issues.push(`${path}.id: "current" is reserved`);
      if (!Array.isArray(sc.remove) || !Array.isArray(sc.changes))
        return void issues.push(`${path}: { id, name, remove, changes } expected`);
      for (const id of sc.remove)
        if (typeof id !== 'string' || !itemIds.has(id))
          issues.push(`${path}.remove: unknown item ${String(id)}`);
      sc.changes.forEach((c: unknown, j: number) => {
        const cp = `${path}.changes[${j}]`;
        if (!isObj(c) || typeof c.itemId !== 'string')
          return void issues.push(`${cp}: itemId expected`);
        if (!itemIds.has(c.itemId)) issues.push(`${cp}: unknown item ${c.itemId}`);
        if (c.amount !== undefined && !isInt(c.amount))
          issues.push(`${cp}.amount: integer expected`);
        if (
          c.dayOfMonth !== undefined &&
          !(isInt(c.dayOfMonth) && c.dayOfMonth >= 1 && c.dayOfMonth <= 31)
        )
          issues.push(`${cp}.dayOfMonth: integer 1..31 expected`);
        for (const f of ['effectiveFrom', 'start', 'end'] as const)
          if (c[f] !== undefined && !isDay(c[f])) issues.push(`${cp}.${f}: YYYY-MM-DD expected`);
      });
    });
  if (Array.isArray(x.actuals))
    x.actuals.forEach((a: unknown, i: number) => {
      if (isObj(a) && typeof a.itemId === 'string' && !itemIds.has(a.itemId))
        issues.push(`actuals[${i}]: unknown item ${a.itemId}`);
    });
  if (Array.isArray(x.closedMonths))
    x.closedMonths.forEach((m: unknown, i: number) => {
      if (!isObj(m)) return;
      for (const part of ['planned', 'actual'] as const) {
        const s = m[part];
        if (!isObj(s) || !SUMMARY_FIELDS.every((f) => isInt(s[f])) || s.month !== m.month)
          issues.push(`closedMonths[${i}].${part}: complete month summary expected`);
      }
      if (Array.isArray(m.lines))
        m.lines.forEach((l: unknown, j: number) => {
          if (
            !isObj(l) ||
            typeof l.id !== 'string' ||
            typeof l.label !== 'string' ||
            !['fixed', 'variable', 'income'].includes(l.block as string) ||
            !isInt(l.amount)
          )
            issues.push(`closedMonths[${i}].lines[${j}]: { id, label, block, amount } expected`);
        });
    });
  const cur = isObj(x.budget) && isObj(x.budget.currency) ? x.budget.currency : undefined;
  if (cur && (typeof cur.code !== 'string' || cur.code === ''))
    issues.push('budget.currency.code: non-empty string expected');
}

export const isBudgetData = (x: unknown): x is BudgetData => validateBudgetData(x).length === 0;
