import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { Money } from '../../../src/engine';
import { parseAmount, parseMonth } from '../../../src/import-export';

describe('parseAmount', () => {
  it.each([
    ['800', 80000],
    ['1 200,50', 120050],
    ['1 200,50 €', 120050],
    ['1,200.50', 120050],
    ['1.200,50', 120050],
    ['1,200', 120000],
    ['1.200', 120000],
    ['12,5', 1250],
    ['12.5', 1250],
    ['-12,30', -1230],
    ['−12,30', -1230],
    ['12,30-', -1230],
    ['(12.30)', -1230],
    ['+7', 700],
    ['$ 3.99', 399],
    ['0,05', 5],
    ['(12,50) €', -1250],
    ['$(12.50)', -1250],
    ['-€0.01', -1],
    ['0,500', undefined],
    ['0.5', 50],
  ])('%s', (text, expected) => {
    expect(parseAmount(text)).toBe(expected);
  });
  it.each([
    '',
    'abc',
    '1.2.3',
    '12,3456',
    '--',
    '€',
    '1,2,3,4',
    'Note 3',
    '1e3',
    '11/2026 x',
    '12 EUR 50',
    '1,23,456',
  ])('rejects %j', (text) => {
    expect(parseAmount(text)).toBeUndefined();
  });
  it('rejects values that are not text or numbers instead of throwing', () => {
    expect(parseAmount(new Date() as unknown as string)).toBeUndefined();
    expect(parseAmount(true as unknown as string)).toBeUndefined();
    expect(parseAmount(null)).toBeUndefined();
  });
  it('handles spreadsheet numbers and other exponents', () => {
    expect(parseAmount(12.3)).toBe(1230);
    expect(parseAmount(0.1 + 0.2)).toBe(30);
    expect(parseAmount(NaN)).toBeUndefined();
    expect(parseAmount('1 200', 0)).toBe(1200);
    expect(parseAmount('1,234', 3)).toBe(1234);
  });
  it('property: round-trips with the Money formatter in several locales', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -99_999_999, max: 99_999_999 }),
        fc.constantFrom('fr-FR', 'en-US', 'de-DE'),
        (units, locale) => {
          expect(parseAmount(Money.fromMinorUnits(units).format(locale))).toBe(units);
        },
      ),
    );
  });
});

describe('parseMonth', () => {
  it.each([
    ['2026-11', '2026-11'],
    ['2026-11-15', '2026-11'],
    ['2026-11-15T00:00:00Z', '2026-11'],
    ['11/2026', '2026-11'],
    ['15/11/2026', '2026-11'],
    ['nov. 2026', '2026-11'],
    ['Nov 2026', '2026-11'],
    ['November 2026', '2026-11'],
    ['Novembre 2026', '2026-11'],
    ['janv. 2027', '2027-01'],
    ['févr-27', '2027-02'],
    ['2026/11/05', '2026-11'],
    ['2026.11', '2026-11'],
    ['déc 2026', '2026-12'],
  ])('%s', (text, expected) => {
    expect(parseMonth(text)).toBe(expected);
  });
  it('reads dates (UTC) and Excel serial numbers', () => {
    expect(parseMonth(new Date(Date.UTC(2026, 10, 1)))).toBe('2026-11');
    expect(parseMonth(46327)).toBe('2026-11'); // 2026-11-01
    expect(parseMonth(1)).toBeUndefined();
  });
  it.each([
    '',
    'hello',
    '2026-13',
    '13/2026',
    '2026-02-31',
    'marketing 2026',
    'Decor 24',
    'nov 12',
    null,
    undefined,
    true,
  ])('rejects %j', (v) => {
    expect(parseMonth(v)).toBeUndefined();
  });
});
