import type { BudgetData } from '../../../../engine';
import type { BackupInspection } from '../../../../import-export';
import type { Extras } from '../extras';

type Failure = Extract<BackupInspection, { ok: false }>;

/** What the error screen shows for a refused file: message keys (under "restore.error.") and parameters. */
export interface RestoreErrorView {
  /** Second line of the file card ("Version 5 · créée avec une version plus récente"). */
  detailKey: string;
  /** The red line explaining the problem. */
  messageKey: string;
  /** The closing advice; "update" asks the user to update the app, "retry" to choose another file. */
  adviceKey: 'advice.update' | 'advice.retry';
  params: Record<string, string | number>;
}

/** Maps the failure of `inspectBackup` to what the error screen says. Every case ends with "no data changed". */
export function describeRestoreError(failure: Failure): RestoreErrorView {
  const params = {
    found: failure.fileVersion ?? 0,
    supported: failure.supportedVersion,
  };
  switch (failure.error) {
    case 'newer-version':
      return {
        detailKey: 'detail.newer',
        messageKey: 'message.newer',
        adviceKey: 'advice.update',
        params,
      };
    case 'unreadable':
      return {
        detailKey: 'detail.unreadable',
        messageKey: 'message.unreadable',
        adviceKey: 'advice.retry',
        params,
      };
    case 'not-gigi':
      return {
        detailKey: 'detail.notGigi',
        messageKey: 'message.notGigi',
        adviceKey: 'advice.retry',
        params,
      };
    case 'invalid-version':
    case 'missing-migration':
    case 'migration-failed':
      return {
        detailKey: 'detail.version',
        messageKey: 'message.version',
        adviceKey: 'advice.retry',
        params,
      };
    case 'invalid-data':
      return {
        detailKey: 'detail.invalid',
        messageKey: 'message.invalid',
        adviceKey: 'advice.retry',
        params,
      };
  }
}

/** The failure of an inspection, or undefined when the file is valid. */
export function failureOf(inspection: BackupInspection): Failure | undefined {
  return inspection.ok ? undefined : inspection;
}

/**
 * Scenarios and switched-off events are stored beside the settings, not in backups. After a restore those that
 * point at an item the restored budget does not have are dropped (an event that cannot be switched on again, a
 * scenario the engine would reject). Returns the same extras when nothing has to go.
 */
export function pruneExtras(extras: Extras, data: BudgetData): Extras {
  const known = new Set(data.items.map((p) => p.id));
  const scenarios = extras.scenarios.filter(
    (s) => s.remove.every((id) => known.has(id)) && s.changes.every((c) => known.has(c.itemId)),
  );
  const disabledEvents = extras.disabledEvents.filter(
    (e) => e.activates.every((id) => known.has(id)) && e.stops.every((id) => known.has(id)),
  );
  if (
    scenarios.length === extras.scenarios.length &&
    disabledEvents.length === extras.disabledEvents.length
  )
    return extras;
  return { scenarios, disabledEvents };
}
