import type { BudgetData } from './types';

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const PERIODICITIES = ['monthly', 'quarterly', 'yearly', 'every-n-months', 'one-off'];
const ITEM_TYPES = ['recurring', 'one-off', 'variable', 'savings'];
const INCOME_TYPES = ['base', 'bonus', 'one-off'];

type Rec = Record<string, unknown>;
const isObj = (x: unknown): x is Rec => typeof x === 'object' && x !== null && !Array.isArray(x);
const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x);
const isDay = (x: unknown): boolean => typeof x === 'string' && DAY.test(x);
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
    if (!isInt(b.minBalance)) issues.push('budget.minBalance: integer expected');
    if (!(isInt(b.overdraft) && b.overdraft >= 0))
      issues.push('budget.overdraft: integer >= 0 expected');
    if (typeof b.provisionEnabled !== 'boolean')
      issues.push('budget.provisionEnabled: boolean expected');
  }

  const arrays = ['items', 'incomes', 'checkpoints', 'closedMonths', 'events', 'actuals'] as const;
  for (const k of arrays) if (!Array.isArray(x[k])) issues.push(`${k}: array expected`);

  if (Array.isArray(x.items))
    x.items.forEach((p: unknown, i: number) => {
      const path = `items[${i}]`;
      if (!isObj(p)) return void issues.push(`${path}: object expected`);
      checkSchedule(p, path, issues);
      if (!ITEM_TYPES.includes(p.type as string)) issues.push(`${path}.type: unknown value`);
      if (typeof p.category !== 'string') issues.push(`${path}.category: string expected`);
      if (
        p.spread !== undefined &&
        !(isObj(p.spread) && isInt(p.spread.installments) && p.spread.installments >= 1)
      )
        issues.push(`${path}.spread.installments: integer >= 1 expected`);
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
    });
  if (Array.isArray(x.checkpoints))
    x.checkpoints.forEach((p: unknown, i: number) => {
      if (!isObj(p) || typeof p.id !== 'string' || !isDay(p.date) || !isInt(p.amount))
        issues.push(`checkpoints[${i}]: { id, date, amount } expected`);
    });
  if (Array.isArray(x.closedMonths))
    x.closedMonths.forEach((m: unknown, i: number) => {
      if (
        !isObj(m) ||
        !isMonth(m.month) ||
        !isObj(m.planned) ||
        !isObj(m.actual) ||
        !Array.isArray(m.lines) ||
        !isInt((m.actual as Rec).closingBalance)
      )
        issues.push(`closedMonths[${i}]: { month, planned, actual, lines } expected`);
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
  return issues;
}

export const isBudgetData = (x: unknown): x is BudgetData => validateBudgetData(x).length === 0;
