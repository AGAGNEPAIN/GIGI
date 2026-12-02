import { dailyRate, diffDays, type BudgetData, type Day } from '../../../../engine';
import { frenchKeys } from '../../../i18n/index.svelte';
import { m } from '../msg';

/** A backup older than this many days triggers the warning banner (F9: "alerte si plus de 30 jours"). */
export const BACKUP_STALE_DAYS = 30;

export type BackupStatus =
  { kind: 'never'; stale: true } | { kind: 'age'; days: number; stale: boolean };

/** Age of the last backup. A backup dated in the future (clock change) counts as today. */
export function backupStatus(lastBackupDay: Day | undefined, today: Day): BackupStatus {
  if (lastBackupDay === undefined) return { kind: 'never', stale: true };
  const days = Math.max(0, diffDays(lastBackupDay, today));
  return { kind: 'age', days, stale: days > BACKUP_STALE_DAYS };
}

/** Message key and count for "Dernière sauvegarde : il y a 34 jours" ("aujourd’hui", "hier"). */
export function backupMessage(status: BackupStatus): { key: string; count: number } {
  if (status.kind === 'never') return { key: 'settings.backup.never', count: 0 };
  if (status.days === 0) return { key: 'settings.backup.today', count: 0 };
  if (status.days === 1) return { key: 'settings.backup.yesterday', count: 1 };
  return { key: 'settings.backup.ago', count: status.days };
}

const known = (key: string): boolean => frenchKeys().includes(`transferSettings.${key}`);

/** "Euro", or the code itself when it has no name in the messages. */
export const currencyName = (code: string): string =>
  known(`settings.currencyName.${code}`) ? m(`settings.currencyName.${code}`) : code;
export const languageName = (code: string): string =>
  known(`settings.languageName.${code}`) ? m(`settings.languageName.${code}`) : code;

/** "Euro · Français". Unknown codes are shown as they are. */
export function currencyAndLanguage(currencyCode: string, language: string): string {
  return m('settings.currencyAndLanguage', {
    currency: currencyName(currencyCode),
    language: languageName(language),
  });
}

/** Monthly spending suggested by the measure of the past (whole currency units), or undefined without a measure. */
export function lifeSuggestion(d: BudgetData): number | undefined {
  const r = dailyRate(d);
  if (!r.active || r.rate <= 0) return undefined;
  const unit = 10 ** d.budget.currency.exponent;
  return Math.round((r.rate * 365) / 12 / unit) * unit;
}
