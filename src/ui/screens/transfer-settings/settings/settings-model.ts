import { diffDays, type Day } from '../../../../engine';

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

const CURRENCY_NAMES: Record<string, string> = { EUR: 'Euro' };
const LANGUAGE_NAMES: Record<string, string> = { fr: 'Français' };

/** "Euro · Français". Unknown codes are shown as they are. */
export function currencyAndLanguage(currencyCode: string, language: string): string {
  return `${CURRENCY_NAMES[currencyCode] ?? currencyCode} · ${LANGUAGE_NAMES[language] ?? language}`;
}

export const currencyName = (code: string): string => CURRENCY_NAMES[code] ?? code;
export const languageName = (code: string): string => LANGUAGE_NAMES[code] ?? code;
