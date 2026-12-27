import { normalizeBudgetData, validateBudgetData, type BudgetData, type Day } from '../engine';
import {
  CURRENT_SCHEMA_VERSION,
  MIGRATIONS,
  migrate,
  type Migrations,
  type StoredDocument,
} from './schema';
import type { LockSettings } from '../device/lock-core';
import { CorruptValueError, type Storage } from './storage';

const BUDGET_KEY = 'budget';
const DRAFT_KEY = 'draft';
const SETTINGS_KEY = 'settings';
/**
 * Copies kept before anything is overwritten: the two budgets replaced by the last restores (most recent first)
 * and an unreadable one. A second restore must not destroy the user's original data.
 */
const PREVIOUS_KEY = 'budget.prev';
const PREVIOUS_OLDER_KEY = 'budget.prev2';
const CORRUPT_KEY = 'budget.corrupt';

export type LoadResult =
  | { status: 'empty' }
  | { status: 'ok'; data: BudgetData }
  | { status: 'incompatible'; version: number }
  | { status: 'corrupt'; issues: string[] };

export interface AppSettings {
  theme: 'light' | 'dark' | 'system';
  language: string;
  /** Day of the last exported backup, used for the "backup is old" banner. */
  lastBackupDay?: Day;
  reminderDay?: number;
  /** Mirrors `lock !== undefined` (kept for older readers). */
  lockEnabled: boolean;
  /** The app lock: salted PIN hash, optional WebAuthn credential, failed-attempt counters. See src/device/lock-core.ts. */
  lock?: LockSettings;
  numberFormat?: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  language: 'fr',
  lockEnabled: false,
};

/** An onboarding draft, saved after every step so the user can resume. */
export interface Draft {
  step: string;
  state: unknown;
}

export class InvalidDataError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid budget data: ${issues.slice(0, 3).join('; ')}`);
  }
}

/** Reads and writes the budget, onboarding draft and settings through a Storage. */
export class BudgetRepository {
  constructor(
    private readonly storage: Storage,
    private readonly migrations: Migrations = MIGRATIONS,
    private readonly version = CURRENT_SCHEMA_VERSION,
  ) {}

  /** First launch detection: no budget stored. */
  async hasBudget(): Promise<boolean> {
    return (await this.storage.readText(BUDGET_KEY)) !== undefined;
  }

  async load(): Promise<LoadResult> {
    let doc: unknown;
    try {
      doc = await this.storage.read(BUDGET_KEY);
    } catch (e) {
      if (e instanceof CorruptValueError)
        return { status: 'corrupt', issues: ['stored budget is not valid JSON'] };
      throw e;
    }
    if (doc === undefined) return { status: 'empty' };
    if (typeof doc !== 'object' || doc === null || Array.isArray(doc))
      return { status: 'corrupt', issues: ['stored budget is not an object'] };
    const stored = doc as Partial<StoredDocument>;
    const migrated = migrate(stored.schemaVersion, stored.data, this.migrations, this.version);
    if (!migrated.ok) {
      return migrated.reason === 'newer-version'
        ? { status: 'incompatible', version: migrated.version }
        : { status: 'corrupt', issues: [`schemaVersion: ${migrated.reason}`] };
    }
    const issues = validateBudgetData(migrated.data);
    if (issues.length > 0) return { status: 'corrupt', issues };
    return { status: 'ok', data: normalizeBudgetData(migrated.data as BudgetData) };
  }

  /**
   * Validates, then writes. Nothing is ever destroyed silently: an unreadable stored budget is first copied to
   * a recovery key, and with `keepPrevious` the budget being replaced is copied too (used by restore).
   */
  async save(data: BudgetData, opts: { keepPrevious?: boolean } = {}): Promise<void> {
    const issues = validateBudgetData(data);
    if (issues.length > 0) throw new InvalidDataError(issues);
    const existing = await this.storage.readText(BUDGET_KEY);
    if (existing !== undefined) {
      let readable = true;
      try {
        await this.storage.read(BUDGET_KEY);
      } catch {
        readable = false;
      }
      if (!readable) await this.storage.writeText(CORRUPT_KEY, existing);
      else if (opts.keepPrevious) {
        // The copy of the last restore moves to the older slot before the new one takes its place.
        const last = await this.storage.readText(PREVIOUS_KEY);
        if (last !== undefined) await this.storage.writeText(PREVIOUS_OLDER_KEY, last);
        await this.storage.writeText(PREVIOUS_KEY, existing);
      }
    }
    const doc: StoredDocument = { schemaVersion: this.version, data };
    await this.storage.write(BUDGET_KEY, doc);
  }

  /** Raw text of the budget replaced by the last restore, if any. */
  async previousBudgetText(): Promise<string | undefined> {
    return this.storage.readText(PREVIOUS_KEY);
  }
  /** Raw text of the budget replaced by the restore before the last one, if any. */
  async olderPreviousBudgetText(): Promise<string | undefined> {
    return this.storage.readText(PREVIOUS_OLDER_KEY);
  }
  /** Raw text of an unreadable budget that was set aside, if any. */
  async corruptBudgetText(): Promise<string | undefined> {
    return this.storage.readText(CORRUPT_KEY);
  }

  /** Deletes everything this repository stores (budget, draft, settings). */
  async clearAll(): Promise<void> {
    await Promise.all(
      [BUDGET_KEY, DRAFT_KEY, SETTINGS_KEY, PREVIOUS_KEY, PREVIOUS_OLDER_KEY, CORRUPT_KEY].map(
        (k) => this.storage.remove(k),
      ),
    );
  }

  async loadDraft(): Promise<Draft | undefined> {
    return this.storage.read<Draft>(DRAFT_KEY);
  }
  async saveDraft(draft: Draft): Promise<void> {
    await this.storage.write(DRAFT_KEY, draft);
  }
  async clearDraft(): Promise<void> {
    await this.storage.remove(DRAFT_KEY);
  }

  async loadSettings(): Promise<AppSettings> {
    return {
      ...DEFAULT_SETTINGS,
      ...(await this.storage.read<Partial<AppSettings>>(SETTINGS_KEY)),
    };
  }
  async saveSettings(settings: AppSettings): Promise<void> {
    await this.storage.write(SETTINGS_KEY, settings);
  }
}
