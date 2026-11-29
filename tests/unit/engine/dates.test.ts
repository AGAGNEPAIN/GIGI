import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  clampedDay,
  diffDays,
  daysInMonth,
  endOfMonth,
  monthOf,
} from '../../../src/engine';

describe('dates', () => {
  it('days in a month, leap years included', () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2100, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(2026, 11)).toBe(30);
  });
  it('adds days and measures gaps', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(diffDays('2026-10-15', '2026-11-15')).toBe(31);
    expect(diffDays('2026-11-15', '2026-10-15')).toBe(-31);
  });
  it('months: add, end, clamped day', () => {
    expect(addMonths('2026-11', 3)).toBe('2027-02');
    expect(addMonths('2026-01', -2)).toBe('2025-11');
    expect(monthOf('2026-11-15')).toBe('2026-11');
    expect(endOfMonth('2026-02')).toBe('2026-02-28');
    expect(clampedDay('2026-02', 31)).toBe('2026-02-28');
    expect(clampedDay('2026-04', 15)).toBe('2026-04-15');
  });
});
