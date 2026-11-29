import { describe, expect, it } from 'vitest';
import {
  detectColumns,
  detectDelimiter,
  guessColumnsFromData,
  parseCsv,
} from '../../../src/import-export';

describe('parseCsv', () => {
  it('parses commas, quotes, escaped quotes and multi-line cells', () => {
    const t = parseCsv('a,b,c\n"x, y","say ""hi""","line1\nline2"\n');
    expect(t).toEqual([
      ['a', 'b', 'c'],
      ['x, y', 'say "hi"', 'line1\nline2'],
    ]);
  });
  it('detects ; and tab delimiters, handles BOM and CRLF', () => {
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';');
    expect(detectDelimiter('a\tb\tc')).toBe('\t');
    expect(parseCsv('﻿Label;Amount\r\nRent;800\r\nPower;90')).toEqual([
      ['Label', 'Amount'],
      ['Rent', '800'],
      ['Power', '90'],
    ]);
  });
  it('turns empty cells into null and skips fully empty rows', () => {
    expect(parseCsv('a,,c\n,,\nd,e,')).toEqual([
      ['a', null, 'c'],
      ['d', 'e', null],
    ]);
  });
  it('does not count delimiters inside quotes when detecting', () => {
    expect(detectDelimiter('"a,b,c,d";x;y')).toBe(';');
  });
  it('handles a file without a trailing newline and an empty file', () => {
    expect(parseCsv('a,b')).toEqual([['a', 'b']]);
    expect(parseCsv('')).toEqual([]);
  });
});

describe('column detection', () => {
  it('recognises French and English headers', () => {
    expect(detectColumns(['Libellé', 'Montant', 'Mois'])).toEqual({
      label: 0,
      amount: 1,
      month: 2,
    });
    expect(detectColumns(['Month', 'Name', 'Amount'])).toEqual({ label: 1, amount: 2, month: 0 });
    expect(detectColumns(['x', 'y'])).toEqual({});
  });
  it('does not use one column for two fields', () => {
    expect(detectColumns(['Date', 'Total'])).toEqual({ amount: 1, month: 0 });
  });
  it('guesses from the data when there is no header', () => {
    expect(
      guessColumnsFromData([
        ['Rent', '800', '2026-11'],
        ['Power', '90', '2026-11'],
      ]),
    ).toEqual({ label: 0, amount: 1, month: 2 });
  });
});
