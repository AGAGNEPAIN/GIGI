import { describe, expect, it } from 'vitest';
import { FLOW_MAP } from '../../../src/ui/app/flow-map';
import { FLOWS } from '../../fixtures/flows';
import { parseLocation } from '../../../src/ui/app/paths';
import {
  formatDay,
  formatDayWithYear,
  formatMonthShort,
  formatMonthYear,
  formatWeekdayDay,
} from '../../../src/ui/format-date';
import { fictionalBudget } from '../../../src/demo/fiction';
import { livingNow, validateBudgetData } from '../../../src/engine';

/** The ids of the screens listed in the flows. */
const flowNodeIds = (): string[] => [...new Set(FLOWS.flatMap((f) => f.nodes.map((n) => n.id)))];

describe('flow map', () => {
  it('has exactly one entry for each of the 41 screens of the flows', () => {
    const ids = flowNodeIds();
    expect(ids).toHaveLength(41);
    expect(Object.keys(FLOW_MAP).sort()).toEqual([...ids].sort());
  });
  it('every path starts with a slash and names a known seed', () => {
    for (const [id, e] of Object.entries(FLOW_MAP)) {
      expect(e.path.startsWith('/'), id).toBe(true);
      expect(e.seed, id).toMatch(/^[a-z][a-z0-9-]*$/);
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
  it('is valid, with 2,590 left on 28 Nov until the pay of 28 Dec', () => {
    const d = fictionalBudget();
    expect(validateBudgetData(d)).toEqual([]);
    expect(livingNow(d, '2026-11-28')).toMatchObject({ left: 259000, until: '2026-12-27' });
  });
});
