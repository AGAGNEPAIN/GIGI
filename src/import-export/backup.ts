import { normalizeBudgetData, validateBudgetData, type BudgetData, type Day } from '../engine';
import { CURRENT_SCHEMA_VERSION, MIGRATIONS, migrate, type Migrations } from '../storage/schema';
import type { BudgetRepository } from '../storage/repository';

export const BACKUP_APP = 'gigi';

/** User-facing file name, as shown in the mock-ups. */
export const backupFileName = (day: Day): string => `gigi-sauvegarde-${day}.json`;

export interface BackupFile {
  app: typeof BACKUP_APP;
  schemaVersion: number;
  exportedOn: Day;
  data: BudgetData;
}

export interface BackupSummary {
  exportedOn?: Day;
  schemaVersion: number;
  incomes: number;
  items: number;
  checkpoints: number;
  closedMonths: number;
}

export type BackupError =
  | 'unreadable'
  | 'not-gigi'
  | 'newer-version'
  | 'invalid-version'
  | 'missing-migration'
  | 'migration-failed'
  | 'invalid-data';

export type BackupInspection =
  | { ok: true; summary: BackupSummary; data: BudgetData }
  | {
      ok: false;
      error: BackupError;
      fileVersion?: number;
      supportedVersion: number;
      details?: string[];
    };

export function createBackup(
  data: BudgetData,
  exportedOn: Day,
  version = CURRENT_SCHEMA_VERSION,
): string {
  const file: BackupFile = { app: BACKUP_APP, schemaVersion: version, exportedOn, data };
  return JSON.stringify(file, null, 2);
}

/** Reads a backup without touching any stored data: format check, version check, migration, validation. */
export function inspectBackup(
  text: string,
  migrations: Migrations = MIGRATIONS,
  version = CURRENT_SCHEMA_VERSION,
): BackupInspection {
  const fail = (
    error: BackupError,
    extra: Partial<Extract<BackupInspection, { ok: false }>> = {},
  ): BackupInspection => ({ ok: false, error, supportedVersion: version, ...extra });
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return fail('unreadable');
  }
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    (parsed as { app?: unknown }).app !== BACKUP_APP
  )
    return fail('not-gigi');
  const file = parsed as Partial<BackupFile>;
  const migrated = migrate(file.schemaVersion, file.data, migrations, version);
  if (!migrated.ok)
    return fail(migrated.reason === 'newer-version' ? 'newer-version' : migrated.reason, {
      fileVersion: migrated.version,
    });
  const issues = validateBudgetData(migrated.data);
  if (issues.length > 0)
    return fail('invalid-data', { fileVersion: file.schemaVersion, details: issues });
  // A backup written before scenarios existed has none; the format stays version-compatible (no schema bump).
  const data = normalizeBudgetData(migrated.data as BudgetData);
  return {
    ok: true,
    data,
    summary: {
      exportedOn: file.exportedOn,
      schemaVersion: file.schemaVersion!,
      incomes: data.incomes.length,
      items: data.items.length,
      checkpoints: data.checkpoints.length,
      closedMonths: data.closedMonths.length,
    },
  };
}

/** Restores a backup into the repository. Nothing is written unless the whole file is valid. */
export async function restoreBackup(
  text: string,
  repository: BudgetRepository,
  migrations?: Migrations,
  version?: number,
): Promise<BackupInspection> {
  const r = inspectBackup(text, migrations, version);
  // The budget being replaced is kept (budget.prev) so an older backup can never silently destroy newer work.
  if (r.ok) await repository.save(r.data, { keepPrevious: true });
  return r;
}
