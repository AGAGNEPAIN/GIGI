import type { BackupInspection } from '../../../../import-export';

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
