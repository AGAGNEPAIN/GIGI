/** Pure logic of "ask the browser not to clear our data": the request, its stored outcome, and when to warn. */

export type PersistOutcome = 'granted' | 'denied' | 'unsupported';

export const PERSISTENCE_KEY = 'gigi:storage-persistence';

/** The part of `navigator.storage` that is used (absent in old browsers). */
export interface StorageManagerLike {
  persist?: () => Promise<boolean>;
  persisted?: () => Promise<boolean>;
}

/** Asks the browser to keep the data (no ask if already granted). Never throws. */
export async function requestPersistence(
  manager: StorageManagerLike | undefined,
): Promise<PersistOutcome> {
  if (!manager?.persist) return 'unsupported';
  try {
    if (manager.persisted && (await manager.persisted())) return 'granted';
    return (await manager.persist()) ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export function parseOutcome(raw: string | null | undefined): PersistOutcome | undefined {
  return raw === 'granted' || raw === 'denied' || raw === 'unsupported' ? raw : undefined;
}

/** The outcome stored by a previous run, if any. Storage that cannot be read counts as "never asked". */
export function readOutcome(
  store: Pick<Storage, 'getItem'> | undefined,
): PersistOutcome | undefined {
  try {
    return parseOutcome(store?.getItem(PERSISTENCE_KEY));
  } catch {
    return undefined;
  }
}

export function writeOutcome(
  store: Pick<Storage, 'setItem'> | undefined,
  outcome: PersistOutcome,
): void {
  try {
    store?.setItem(PERSISTENCE_KEY, outcome);
  } catch {
    // the outcome is only a convenience: asking again next time is harmless
  }
}

/**
 * The backups section warns that the browser may clear the data only when we asked and were refused (or cannot
 * ask), and the app is not installed (an installed app is much less likely to be evicted).
 */
export function shouldWarnAboutPersistence(input: {
  outcome: PersistOutcome | undefined;
  standalone: boolean;
}): boolean {
  return input.outcome !== undefined && input.outcome !== 'granted' && !input.standalone;
}
