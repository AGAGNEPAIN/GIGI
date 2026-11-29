import { describe, expect, it } from 'vitest';
import {
  analyzeTable,
  buildImportedItems,
  detectColumns,
  detectDelimiter,
  guessColumnsFromData,
  parseCsv,
  parseCsvDetailed,
  parseMonth,
} from '../../../src/import-export';

describe('CSV edge cases', () => {
  it('prefers ";" when "," is only a decimal mark', () => {
    expect(parseCsv('Loyer;650,00\nGaz;40,10')).toEqual([
      ['Loyer', '650,00'],
      ['Gaz', '40,10'],
    ]);
  });
  it('honours an Excel "sep=" line and skips leading blank lines when detecting', () => {
    expect(parseCsv('sep=;\nA,1;B\nC;D')).toEqual([
      ['A,1', 'B'],
      ['C', 'D'],
    ]);
    expect(detectDelimiter('\n\nA;B;C\n1;2;3')).toBe(';');
  });
  it('a stray quote inside an unquoted cell does not swallow the file', () => {
    expect(parseCsv('a,b\n5" pipe,3\nx,1\ny,2')).toEqual([
      ['a', 'b'],
      ['5" pipe', '3'],
      ['x', '1'],
      ['y', '2'],
    ]);
  });
  it('warns about an unterminated quote', () => {
    expect(parseCsvDetailed('a,b\n"oops,3\nx,1').warnings).toHaveLength(1);
  });
  it('keeps the source line of each row (blank lines and multi-line cells)', () => {
    const r = parseCsvDetailed('h1,h2\n\nrent,800\n"two\nlines",5\nlast,1');
    expect(r.lines).toEqual([1, 3, 4, 6]);
  });
});

describe('analysis fixes', () => {
  const map = { label: 0, amount: 1, month: 2 };
  it('reports the real file line of an anomaly', () => {
    const r = parseCsvDetailed('L,A,M\n\nRent,800,2026-11\nBad,abc,2026-11');
    const out = analyzeTable(r.rows, map, { hasHeader: true, sourceLines: r.lines });
    expect(out.anomalies).toEqual([{ kind: 'invalid-amount', row: 4, label: 'Bad' }]);
  });
  it('"Total Energies" is an item, not a file total', () => {
    const out = analyzeTable(parseCsv('L,A,M\nTotal Energies,80,2026-11\nRent,800,2026-11'), map, {
      hasHeader: true,
    });
    expect(out.items.map((p) => p.label)).toEqual(['Total Energies', 'Rent']);
    expect(out.anomalies).toEqual([]);
  });
  it('a total without a month is compared with the latest month, not the whole file', () => {
    const csv = 'L,A,M\nRent,800,2026-10\nRent,800,2026-11\nPower,90,2026-11\nTotal,890,';
    expect(analyzeTable(parseCsv(csv), map, { hasHeader: true }).anomalies).toEqual([]);
  });
  it('a repeated line with a different amount is added up, not lost', () => {
    const out = analyzeTable(parseCsv('L,A,M\nInsurance,30,2026-11\nInsurance,12,2026-11'), map, {
      hasHeader: true,
    });
    expect(out.items[0]!.amount).toBe(4200);
    expect(out.anomalies[0]).toMatchObject({ kind: 'duplicate', sameAmount: false });
  });
  it('flags negative amounts instead of silently turning refunds into expenses', () => {
    const out = analyzeTable(parseCsv('L,A,M\nRent,-500,2026-11'), map, { hasHeader: true });
    expect(out.anomalies).toEqual([{ kind: 'negative-amount', label: 'Rent', declared: -50000 }]);
  });
  it('does not throw on date or boolean amount cells', () => {
    const rows = [
      ['a', new Date()],
      ['b', true],
      ['c', 5],
    ];
    const out = analyzeTable(rows, { label: 0, amount: 1 }, { hasHeader: false });
    expect(out.items.map((p) => p.label)).toEqual(['c']);
    expect(out.anomalies.map((a) => a.kind)).toEqual(['invalid-amount', 'invalid-amount']);
  });
  it('imported ids never collide with existing ones', () => {
    const built = buildImportedItems(
      [
        { label: 'A', amount: 100, months: [] },
        { label: 'B', amount: 200, months: [] },
      ],
      '2026-01-01',
      ['imported-1', 'imported-3'],
    );
    expect(built.items.map((i) => i.id)).toEqual(['imported-2', 'imported-4']);
  });
  it('month-first dates are supported on request', () => {
    expect(parseMonth('03/04/2026')).toBe('2026-04');
    expect(parseMonth('03/04/2026', { dayFirst: false })).toBe('2026-03');
    expect(parseMonth('25/04/2026', { dayFirst: false })).toBe('2026-04');
    expect(parseMonth('04/25/2026')).toBe('2026-04');
  });
});

describe('column guessing fixes', () => {
  it('prefers the keyword priority over column order', () => {
    expect(detectColumns(['Catégorie', 'Libellé', 'Montant', 'Total'])).toEqual({
      label: 1,
      amount: 2,
    });
  });
  it('does not take "Periodicite" for a month column', () => {
    expect(detectColumns(['Libellé', 'Montant', 'Periodicite'])).toEqual({ label: 0, amount: 1 });
  });
  it('classifies header-less columns by content, including French-formatted amounts', () => {
    const rows = [
      ['Loyer', '1 200,50', '2026-11'],
      ['Gaz', '1.234,56', '2026-11'],
    ];
    expect(guessColumnsFromData(rows)).toEqual({ label: 0, amount: 1, month: 2 });
  });
});
