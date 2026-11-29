import { fictionalBudget } from '../../../demo/fiction';
import { createBackup } from '../../../import-export';
import { CURRENT_SCHEMA_VERSION } from '../../../storage/schema';

/**
 * Built-in sample files for deterministic tests and demos. They are only reachable through `?demo=...` and only
 * when the build has `VITE_TEST_HOOKS=1` (see `demoName`). Every value is fictional.
 */
export const DEMO_BACKUP_VALID_NAME = 'gigi-sauvegarde-2026-11-20.json';
export const DEMO_BACKUP_NEWER_NAME = 'gigi-sauvegarde-2027-02-02.json';
export const DEMO_IMPORT_NAME = 'budget-2026.csv';

/** A valid backup of the fictional budget. */
export function demoBackupValid(): string {
  return createBackup(fictionalBudget(), '2026-11-20');
}

/** A backup written by a newer version of the app (two versions ahead): it must be refused untouched. */
export function demoBackupIncompatible(): string {
  const file = JSON.parse(createBackup(fictionalBudget(), '2027-02-02')) as Record<string, unknown>;
  file.schemaVersion = CURRENT_SCHEMA_VERSION + 2;
  return JSON.stringify(file);
}

/**
 * A spreadsheet export with 11 different items for November 2026, "Internet" twice with the same amount, an
 * annual insurance entered as monthly (high value) and a total row that does not match the sum of the lines.
 */
export function demoImportCsv(): string {
  return [
    'Libellé,Montant,Mois',
    'Loyer,800,2026-11',
    'Assurance habitation,1200,2026-11',
    'Courses,250,2026-11',
    'Mutuelle,120,2026-11',
    'Carburant,95,2026-11',
    'Électricité,90,2026-11',
    'Assurance auto,85,2026-11',
    'Mobile,80,2026-11',
    'Eau,60,2026-11',
    'Internet,30,2026-11',
    'Internet,30,2026-11',
    'Abonnements,25,2026-11',
    'Total,2980,2026-11',
  ].join('\n');
}
