import type { Checkpoint } from './types';

/** Checkpoints by date, one per day (the last one entered wins). */
export function sortCheckpoints(cps: Checkpoint[]): Checkpoint[] {
  const byDate = new Map<string, Checkpoint>();
  for (const p of [...cps].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)))
    byDate.set(p.date, p);
  return [...byDate.values()];
}
