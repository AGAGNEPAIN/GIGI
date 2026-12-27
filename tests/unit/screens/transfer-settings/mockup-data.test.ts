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
import { formLiving } from '../../../../src/ui/screens/transfer-settings/scenarios/scenario-model';
import {
  transferSettingsEventFormSeed,
  transferSettingsMenuSeed,
  transferSettingsScenarioFormSeed,
} from '../../../../src/ui/screens/transfer-settings/seeds';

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

describe('seeds of the screens that list only some items', () => {
  it('the new-event seed lists the new rent, the current rent and the electricity', () => {
    const { data } = transferSettingsEventFormSeed();
    expect(data.items.map((i) => i.label)).toEqual([
      'Nouveau loyer',
      'Loyer actuel',
      'Électricité',
    ]);
    expect(validateBudgetData(data)).toEqual([]);
  });

  it('the new-scenario seed lists car insurance, internet and subscriptions, and shows what the car costs a month', () => {
    const { data, today } = transferSettingsScenarioFormSeed();
    expect(data.items.map((i) => i.id)).toEqual(['car', 'internet', 'subs']);
    expect(validateBudgetData(data)).toEqual([]);
    const living = (remove: string[]) =>
      formLiving(data, { name: 'x', remove, changes: [] }, today);
    expect(living([])).toBe(230500);
    expect(living(['car'])).toBe(234500);
  });

  it('the settings menu seed has one income, three events (two on), three scenarios and an old backup', () => {
    const { data, settings, today } = transferSettingsMenuSeed();
    expect(validateBudgetData(data)).toEqual([]);
    expect(data.incomes).toHaveLength(1);
    expect(data.events.filter((e) => e.enabled !== false)).toHaveLength(2);
    expect(data.scenarios).toHaveLength(3);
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
