import type { BudgetData } from '../engine';
import type { BudgetRepository, LoadResult } from '../storage/repository';
import type { RemoteBudget, RemoteDocument, SyncRecord } from './types';

export type SyncOutcome =
  /** Both copies are the same (or there is nothing to exchange yet). */
  | { kind: 'same' }
  | { kind: 'sent' }
  | { kind: 'received'; data: BudgetData }
  /** Both copies changed: only the user can tell which one to keep. */
  | { kind: 'conflict'; remote: RemoteDocument; data: BudgetData }
  /** The online copy was written by a newer version of the app. */
  | { kind: 'newer-version' }
  | { kind: 'unreadable' }
  /** The online copy was deleted from another device. */
  | { kind: 'gone' }
  /** The sync was switched off, or the data erased, during the exchange. */
  | { kind: 'off' };

/** Which copy the user keeps after a conflict. */
export type Keep = 'device' | 'cloud';

/** Tries again when a copy changes during the exchange. */
const ATTEMPTS = 3;

/**
 * Brings the budget of this device and the online copy together. The device always holds a complete budget and works
 * without network; a copy is replaced only when it has no change of its own, or when the user chose (`resolution`).
 * A resolution only holds for the online copy the user was shown.
 */
export async function syncBudget(
  repository: BudgetRepository,
  cloud: RemoteBudget,
  now: () => string,
  resolution?: { keep: Keep; revision: number; savedAt: string },
): Promise<SyncOutcome> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const outcome = await exchange(repository, cloud, now, resolution);
    if (outcome) return outcome;
  }
  throw new Error('The budget keeps changing during the sync');
}

async function exchange(
  repository: BudgetRepository,
  cloud: RemoteBudget,
  now: () => string,
  resolution?: { keep: Keep; revision: number; savedAt: string },
): Promise<SyncOutcome | undefined> {
  const remote = await cloud.read();
  // Read after the network, so that a change made while waiting is seen.
  const record = await repository.loadSync();
  if (!record) return { kind: 'off' };
  const local = await repository.budgetText();

  const remember = (doc: RemoteDocument, text: string): Promise<void> =>
    remembered(repository, record, doc, text);
  const send = async (text: string, expected: number): Promise<SyncOutcome | undefined> => {
    const doc = { text, revision: expected + 1, savedAt: now() };
    if (!(await cloud.write(doc, expected))) return undefined;
    await remember(doc, text);
    return { kind: 'sent' };
  };

  if (!remote) {
    if (record.revision > 0) return { kind: 'gone' };
    return local === undefined ? { kind: 'same' } : send(local, 0);
  }
  if (remote.text === local) {
    await remember(remote, local);
    return { kind: 'same' };
  }

  const changedHere = local !== undefined && local !== record.text;
  const changedThere = remote.revision !== record.revision || remote.savedAt !== record.savedAt;
  if (!changedThere && changedHere) return send(local, remote.revision);
  // Received earlier and rewritten in the form of this version: nothing new on either side.
  if (!changedThere && local !== undefined) return { kind: 'same' };

  const read = repository.parse(remote.text);
  if (read.status !== 'ok') return refused(read);
  if (changedHere) {
    const chosen =
      resolution?.revision === remote.revision && resolution.savedAt === remote.savedAt
        ? resolution.keep
        : undefined;
    if (!chosen) return { kind: 'conflict', remote, data: read.data };
    if (chosen === 'device') {
      await repository.setAside(remote.text);
      return send(local, remote.revision);
    }
  }
  await repository.save(read.data, { keepPrevious: changedHere });
  await remember(remote, (await repository.budgetText())!);
  return { kind: 'received', data: read.data };
}

function refused(read: Exclude<LoadResult, { status: 'ok' }>): SyncOutcome {
  return { kind: read.status === 'incompatible' ? 'newer-version' : 'unreadable' };
}

async function remembered(
  repository: BudgetRepository,
  record: SyncRecord,
  doc: RemoteDocument,
  text: string,
): Promise<void> {
  // Switched off or erased while the answer was on its way: nothing must bring the sync back.
  const current = await repository.loadSync();
  if (current?.uid !== record.uid) return;
  const { uid, email } = record;
  await repository.saveSync({ uid, email, revision: doc.revision, savedAt: doc.savedAt, text });
}
