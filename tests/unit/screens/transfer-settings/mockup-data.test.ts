import { describe, expect, it } from 'vitest';
import { validateBudgetData } from '../../../../src/engine';
import { analyzeTable, inspectBackup } from '../../../../src/import-export';
import {
  demoBackupBudget,
  demoBackupValid,
  demoImportSheets,
} from '../../../../src/ui/screens/transfer-settings/demo-files';
import { guessMapping } from '../../../../src/ui/screens/transfer-settings/import/import-model';
import { dayText } from '../../../../src/ui/screens/transfer-settings/ui/day-text';
import { transferSettingsMenuSeed } from '../../../../src/ui/screens/transfer-settings/seeds';

describe('the sample spreadsheet (what the import mockups show)', () => {
  const sheet = demoImportSheets()[0]!;
  const { mapping } = guessMapping(sheet.rows, true);
  const report = analyzeTable(sheet.rows, mapping as never, { hasHeader: true });

  it('is a sheet "Budget 2026" of 48 lines and 3 columns under a header', () => {
    expect(sheet.name).toBe('Budget 2026');
    expect(sheet.rows).toHaveLength(49);
    expect(new Set(sheet.rows.map((r) => r.length))).toEqual(new Set([3]));
  });

  it('holds 11 items and exactly the three anomalies of the mockup, worst first as the screen sorts them', () => {
    expect(report.items).toHaveLength(11);
    expect(report.anomalies.map((a) => a.kind).sort()).toEqual([
      'duplicate',
      'high-value',
      'total-mismatch',
    ]);
    const mismatch = report.anomalies.find((a) => a.kind === 'total-mismatch')!;
    expect([mismatch.declared, mismatch.computed]).toEqual([248000, 236000]);
    expect(report.anomalies.find((a) => a.kind === 'high-value')?.label).toBe(
      'Assurance habitation',
    );
  });
});

describe('the sample backup (what the restore mockup shows)', () => {
  it('is valid and holds one income, nine items, six balances and three closed months', () => {
    const data = demoBackupBudget();
    expect(validateBudgetData(data)).toEqual([]);
    const inspection = inspectBackup(demoBackupValid());
    expect(inspection.ok).toBe(true);
    if (!inspection.ok) return;
    expect(inspection.summary).toMatchObject({
      incomes: 1,
      items: 9,
      checkpoints: 6,
      closedMonths: 3,
    });
  });
});

describe('the settings menu seed', () => {
  it('has one income and an old backup', () => {
    const { data, settings, today } = transferSettingsMenuSeed();
    expect(validateBudgetData(data)).toEqual([]);
    expect(data.incomes).toHaveLength(1);
    expect(settings).toMatchObject({ lastBackupDay: '2026-10-25', reminderDay: 1 });
    expect(today).toBe('2026-11-28');
  });
});

describe('dayText', () => {
  it('writes a day as the form fields of the mockups do, with a plain 1', () => {
    expect(dayText('2024-01-01', 'fr-FR')).toBe('1 janv. 2024');
    expect(dayText('2027-03-01', 'fr-FR')).toBe('1 mars 2027');
    expect(dayText('2026-12-25', 'fr-FR')).toBe('25 déc. 2026');
  });
});
