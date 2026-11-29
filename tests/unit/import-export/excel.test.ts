import { describe, expect, it } from 'vitest';
import writeExcelFile from 'write-excel-file/node';
import { analyzeTable, detectColumns, readSpreadsheet } from '../../../src/import-export';

describe('readSpreadsheet (.xlsx)', () => {
  it('reads every sheet, typed cells included, and feeds the analysis', async () => {
    const buffer = await writeExcelFile(
      [
        ['Libellé', 'Montant', 'Mois'],
        ['Loyer', 800, new Date(Date.UTC(2026, 10, 1))],
        ['Électricité', 90, new Date(Date.UTC(2026, 10, 1))],
        ['Total', 890, new Date(Date.UTC(2026, 10, 1))],
      ],
      { dateFormat: 'mm/dd/yyyy' },
    ).toBuffer();
    const sheets = await readSpreadsheet(new Blob([new Uint8Array(buffer)]));
    expect(sheets).toHaveLength(1);
    const rows = sheets[0]!.rows;
    expect(rows[0]).toEqual(['Libellé', 'Montant', 'Mois']);
    const mapping = detectColumns(rows[0]!);
    expect(mapping).toEqual({ label: 0, amount: 1, month: 2 });
    const r = analyzeTable(rows, mapping as Required<typeof mapping>, { hasHeader: true });
    expect(r.items.map((p) => [p.label, p.amount, p.firstMonth])).toEqual([
      ['Loyer', 80000, '2026-11'],
      ['Électricité', 9000, '2026-11'],
    ]);
    expect(r.anomalies).toEqual([]);
  });
});
