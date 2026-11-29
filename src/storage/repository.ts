import { validateBudgetData, type BudgetData, type Day } from '../engine';
import {
  CURRENT_SCHEMA_VERSION,
  MIGRATIONS,
  migrate,
  type Migrations,
  type StoredDocument,
} from './schema';
import type { Storage } from './storage';

const BUDGET_KEY = 'budget';
const DRAFT_KEY = 'draft';
const SETTINGS_KEY = 'settings';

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
  lockEnabled: boolean;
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
    return (await this.storage.read(BUDGET_KEY)) !== undefined;
  }

  async load(): Promise<LoadResult> {
    const doc = await this.storage.read<Partial<StoredDocument>>(BUDGET_KEY);
    if (doc === undefined) return { status: 'empty' };
    const migrated = migrate(doc.schemaVersion, doc.data, this.migrations, this.version);
    if (!migrated.ok) {
      return migrated.reason === 'newer-version'
        ? { status: 'incompatible', version: migrated.version }
        : { status: 'corrupt', issues: [`schemaVersion: ${migrated.reason}`] };
    }
    const issues = validateBudgetData(migrated.data);
    if (issues.length > 0) return { status: 'corrupt', issues };
    return { status: 'ok', data: migrated.data as BudgetData };
  }

  /** Validates, then writes in a single operation. */
  async save(data: BudgetData): Promise<void> {
    const issues = validateBudgetData(data);
    if (issues.length > 0) throw new InvalidDataError(issues);
    const doc: StoredDocument = { schemaVersion: this.version, data };
    await this.storage.write(BUDGET_KEY, doc);
  }

  /** Deletes everything this repository stores (budget, draft, settings). */
  async clearAll(): Promise<void> {
    await Promise.all([BUDGET_KEY, DRAFT_KEY, SETTINGS_KEY].map((k) => this.storage.remove(k)));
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
