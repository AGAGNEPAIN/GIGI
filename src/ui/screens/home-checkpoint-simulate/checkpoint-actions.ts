import type { Day } from '../../../engine';
import type { App } from '../../app/app.svelte';
import { applyCheckpoint, nextCheckpointId, removeCheckpoint } from './checkpoint-model';

/** Saves a balance (adds it, or replaces the one being edited) and returns its id. */
export async function saveCheckpoint(
  app: App,
  entry: { id?: string; date: Day; amount: number; exceptional?: number },
): Promise<string> {
  if (!app.data) throw new Error('No budget to update');
  const id = entry.id ?? nextCheckpointId(app.data);
  await app.update((d) => applyCheckpoint(d, { ...entry, id }).data);
  return id;
}

/** Deletes a balance; everything that depends on it is recalculated and closed months stay frozen. */
export async function deleteCheckpoint(app: App, id: string): Promise<boolean> {
  if (!app.data || removeCheckpoint(app.data, id) === undefined) return false;
  await app.update((d) => removeCheckpoint(d, id) ?? d);
  return true;
}
