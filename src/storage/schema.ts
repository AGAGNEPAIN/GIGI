import type { BudgetData } from '../engine';

export const CURRENT_SCHEMA_VERSION = 1;

/** The document persisted in storage and inside backup files. */
export interface StoredDocument {
  schemaVersion: number;
  data: BudgetData;
}

/** A migration upgrades the `data` of a document from version n to n + 1. */
export type Migrations = Record<number, (data: unknown) => unknown>;

/** Migrations from older versions. Empty for now: version 1 is the first one. */
export const MIGRATIONS: Migrations = {};

export type MigrationResult =
  | { ok: true; data: unknown }
  | {
      ok: false;
      reason: 'newer-version' | 'invalid-version' | 'missing-migration';
      version: number;
    };

/** Brings `data` from `version` up to `target`, one step at a time. Never mutates its input. */
export function migrate(
  version: unknown,
  data: unknown,
  migrations: Migrations = MIGRATIONS,
  target = CURRENT_SCHEMA_VERSION,
): MigrationResult {
  if (!Number.isInteger(version) || (version as number) < 1)
    return { ok: false, reason: 'invalid-version', version: Number(version) };
  let v = version as number;
  if (v > target) return { ok: false, reason: 'newer-version', version: v };
  let current = data;
  while (v < target) {
    const step = migrations[v];
    if (!step) return { ok: false, reason: 'missing-migration', version: v };
    current = step(current);
    v += 1;
  }
  return { ok: true, data: current };
}
