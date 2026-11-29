import { describe, expect, it } from 'vitest';
import { occurrencesBetween, validateBudgetData } from '../../../src/engine';
import { analyzeTable, buildImportedItems, parseCsv } from '../../../src/import-export';
import { empty } from '../engine/fixtures';

const mapping = { label: 0, amount: 1, month: 2 };
const analyze = (csv: string) => analyzeTable(parseCsv(csv), mapping, { hasHeader: true });

describe('analyzeTable', () => {
  it('groups rows by label and keeps the most recent amount', () => {
    const r = analyze('Label,Amount,Month\nRent,800,2026-10\nRent,820,2026-11\nPower,90,2026-11');
    expect(r.items).toEqual([
      { label: 'Rent', amount: 82000, firstMonth: '2026-10', months: ['2026-10', '2026-11'] },
      { label: 'Power', amount: 9000, firstMonth: '2026-11', months: ['2026-11'] },
    ]);
    expect(r.anomalies).toEqual([]);
  });
  it('flags duplicates (same label and month), noting whether the amount is the same', () => {
    const r = analyze(
      'L,A,M\nInternet,30,2026-11\nInternet,30,2026-11\nPower,90,2026-11\nPower,95,2026-11',
    );
    expect(r.items).toHaveLength(2);
    expect(r.anomalies).toEqual([
      { kind: 'duplicate', row: 3, label: 'Internet', month: '2026-11', sameAmount: true },
      { kind: 'duplicate', row: 5, label: 'Power', month: '2026-11', sameAmount: false },
    ]);
  });
  it('flags a high value (annual amount in a monthly item?)', () => {
    const r = analyze(
      'L,A,M\nRent,800,2026-11\nPower,90,2026-11\nInternet,30,2026-11\nCar,40,2026-11\nHome insurance,1200,2026-11',
    );
    expect(r.anomalies).toEqual([
      { kind: 'high-value', label: 'Home insurance', declared: 120000, computed: 9000 },
    ]);
  });
  it('compares a declared total with the sum of the rows, and does not import it as an item', () => {
    const r = analyze('L,A,M\nRent,800,2026-11\nPower,90,2026-11\nTotal,1000,2026-11');
    expect(r.items.map((p) => p.label)).toEqual(['Rent', 'Power']);
    expect(r.anomalies).toEqual([
      { kind: 'total-mismatch', row: 4, month: '2026-11', declared: 100000, computed: 89000 },
    ]);
    expect(analyze('L,A,M\nRent,800,2026-11\nTotal,800,2026-11').anomalies).toEqual([]);
  });
  it('skips and reports invalid rows without failing', () => {
    const r = analyze(
      'L,A,M\nRent,800,2026-11\nBad,abc,2026-11\n,50,2026-11\n,,\nPower,90,2026-11',
    );
    expect(r.items.map((p) => p.label)).toEqual(['Rent', 'Power']);
    expect(r.anomalies.map((a) => a.kind)).toEqual(['invalid-amount', 'missing-label']);
    expect(r.skippedRows).toBe(2);
  });
  it('works without a month column and without a header row', () => {
    const r = analyzeTable(
      parseCsv('Rent;800\nPower;90'),
      { label: 0, amount: 1 },
      { hasHeader: false },
    );
    expect(r.items).toEqual([
      { label: 'Rent', amount: 80000, firstMonth: undefined, months: [] },
      { label: 'Power', amount: 9000, firstMonth: undefined, months: [] },
    ]);
  });
  it('treats labels case- and space-insensitively', () => {
    expect(analyze('L,A,M\nRent,800,2026-11\n  rent ,800,2026-11').anomalies[0]!.kind).toBe(
      'duplicate',
    );
  });
});

describe('buildImportedItems', () => {
  it('produces valid recurring items that the engine can project, and lists the missing days', () => {
    const r = analyze('L,A,M\nRent,800,2026-10\nPower,90,2026-11');
    const built = buildImportedItems(r.items, '2026-11-01');
    expect(built.needsDay).toEqual(['imported-1', 'imported-2']);
    const data = empty({ items: built.items });
    expect(validateBudgetData(data)).toEqual([]);
    const o = occurrencesBetween(data, '2026-10-01', '2026-12-31');
    expect(o.filter((x) => x.itemId === 'imported-1').map((x) => x.month)).toEqual([
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(o.filter((x) => x.itemId === 'imported-2').map((x) => x.month)).toEqual([
      '2026-11',
      '2026-12',
    ]);
  });
  it('uses the fallback start without months and stores amounts as positive', () => {
    const built = buildImportedItems([{ label: 'Rent', amount: -80000, months: [] }], '2026-05-01');
    expect(built.items[0]).toMatchObject({
      start: '2026-05-01',
      versions: [{ effectiveFrom: '2026-05-01', amount: 80000 }],
    });
  });
});
