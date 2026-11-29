import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FLOW_MAP } from '../../../src/ui/app/flow-map';
import { parseLocation } from '../../../src/ui/app/paths';
import {
  formatDay,
  formatDayWithYear,
  formatMonthShort,
  formatMonthYear,
  formatWeekdayDay,
} from '../../../src/ui/format-date';
import { fictionalBudget, fictionalBudgetWithoutProvision } from '../../../src/demo/fiction';
import { balanceAt, dailyRate, validateBudgetData } from '../../../src/engine';

/** The node ids of flows.html, read from the mockup file itself. */
function flowNodeIds(): string[] {
  const html = readFileSync('_maquettes/gigi-maquettes/flows.html', 'utf8');
  return [...new Set([...html.matchAll(/N\('([A-Za-z0-9]+)'/g)].map((m) => m[1]!))];
}

describe('flow map', () => {
  it('has exactly one entry for each of the 55 screens of flows.html', () => {
    const ids = flowNodeIds();
    expect(ids).toHaveLength(55);
    expect(Object.keys(FLOW_MAP).sort()).toEqual([...ids].sort());
  });
  it('every path starts with a slash and names a known seed', () => {
    for (const [id, e] of Object.entries(FLOW_MAP)) {
      expect(e.path.startsWith('/'), id).toBe(true);
      expect(['none', 'fiction', 'fiction-no-provision', 'fiction-stale', 'draft']).toContain(
        e.seed,
      );
    }
  });
});

describe('paths', () => {
  it('splits hash, path and query', () => {
    expect(parseLocation('#/simulate?amount=100&date=2026-11-20')).toEqual({
      path: '/simulate',
      query: { amount: '100', date: '2026-11-20' },
    });
    expect(parseLocation('')).toEqual({ path: '/', query: {} });
    expect(parseLocation('#/home')).toEqual({ path: '/home', query: {} });
  });
});

describe('date formatting', () => {
  it('formats days the way the mockups write them', () => {
    expect(formatDay('2026-11-15')).toBe('15 nov.');
    expect(formatDay('2026-12-01')).toBe('1er déc.');
    expect(formatDayWithYear('2027-03-01')).toBe('1er mars 2027');
    expect(formatMonthYear('2026-11')).toBe('Novembre 2026');
    expect(formatMonthShort('2026-02')).toBe('févr.');
    expect(formatWeekdayDay('2026-11-28')).toMatch(/^Sam\.? 28 nov\.$/);
  });
  it('works in English too', () => {
    expect(formatDay('2026-12-01', 'en-GB')).toBe('1 Dec');
  });
});

describe('fictional data set', () => {
  it('is valid, with a 33-per-day untracked rate and a low point of 655 on 27 Nov', () => {
    const d = fictionalBudget();
    expect(validateBudgetData(d)).toEqual([]);
    expect(dailyRate(d).rate).toBe(3300);
    expect(balanceAt(d, '2026-11-27')).toBe(65504);
  });
  it('the no-provision variant has no estimable rate', () => {
    expect(dailyRate(fictionalBudgetWithoutProvision()).active).toBe(false);
  });
});
