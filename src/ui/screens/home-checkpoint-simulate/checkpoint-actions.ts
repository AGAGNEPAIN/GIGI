import { awaitedOperations } from '../../../engine';
import type { App } from '../../app/app.svelte';
import {
  applyCheckpoint,
  assessEntry,
  nextCheckpointId,
  pendingToQuery,
  removeCheckpoint,
  type BalanceEntry,
} from './checkpoint-model';
import { withQuery } from './query';

/** Saves a balance (adds it, or replaces the one being edited) and returns its id. */
export async function saveCheckpoint(app: App, entry: BalanceEntry): Promise<string> {
  if (!app.data) throw new Error('No budget to update');
  const id = entry.id ?? nextCheckpointId(app.data);
  await app.update((d) => applyCheckpoint(d, { ...entry, id }).data);
  return id;
}

/**
 * Saves a balance, unless it is very far from what was expected (typing mistake guard): the next screen then asks for
 * a confirmation. Returns the path of the next screen.
 */
export async function submitBalance(app: App, entry: BalanceEntry): Promise<string> {
  const { id, date, amount, exceptional, pending } = entry;
  if (!app.data) throw new Error('No budget to update');
  if (assessEntry(app.data, date, amount, id, exceptional, pending).state === 'unusual')
    return withQuery('/checkpoint/confirm', {
      amount,
      date,
      edit: id,
      exceptional,
      pending: pendingToQuery(awaitedOperations(app.data, date, id), pending),
    });
  const saved = await saveCheckpoint(app, entry);
  return `/checkpoint/saved?id=${encodeURIComponent(saved)}`;
}

/** Deletes a balance; everything that depends on it is recalculated and closed months stay frozen. */
export async function deleteCheckpoint(app: App, id: string): Promise<boolean> {
  if (!app.data || removeCheckpoint(app.data, id) === undefined) return false;
  await app.update((d) => removeCheckpoint(d, id) ?? d);
  return true;
}
