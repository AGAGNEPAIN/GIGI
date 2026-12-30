import { cue } from '../feedback';
import { type BudgetData, type Day } from '../../engine';
import {
  backupFileName,
  createBackup,
  inspectBackup,
  restoreBackup,
  type BackupInspection,
} from '../../import-export';
import { BrowserStorage } from '../../storage/browser-storage';
import {
  DEFAULT_SETTINGS,
  BudgetRepository,
  type AppSettings,
  type Draft,
} from '../../storage/repository';
import type { Storage as AppStorage } from '../../storage/storage';
import type { DeviceServices } from '../../device/types';
import type { LockSettings } from '../../device/lock-core';
import { createDeviceServices } from '../../device/services';
import { applyTheme } from '../theme';
import { deviceToday } from './clock';
import { getSeed } from './seeds';

export type AppStatus = 'loading' | 'ready' | 'incompatible' | 'corrupt';

export interface AppOptions {
  storage?: AppStorage;
  device?: DeviceServices;
  /** Fixed "today" for tests and demos; real use reads the device clock. */
  today?: Day;
  seed?: string;
}

/**
 * The application state: the budget, settings and onboarding draft, loaded from and saved to storage.
 * Screens read `data` and change it only through `update`, which validates and persists.
 */
export class App {
  status = $state<AppStatus>('loading');
  data = $state<BudgetData | undefined>(undefined);
  settings = $state<AppSettings>({ ...DEFAULT_SETTINGS });
  draft = $state<Draft | undefined>(undefined);
  today = $state<Day>(deviceToday());
  /** For the "incompatible version" message: the version found in storage. */
  foundVersion = $state<number | undefined>(undefined);

  /** The user passed the lock in this session. Memory only: a local convenience gate, never stored. */
  unlocked = $state(false);

  /** Told after each change of the stored budget made on this device, and after everything was erased (the sync). */
  onsaved?: () => void;
  onerased?: () => void;

  readonly repository: BudgetRepository;
  readonly device: DeviceServices;

  constructor(private readonly options: AppOptions = {}) {
    this.repository = new BudgetRepository(options.storage ?? new BrowserStorage());
    this.device =
      options.device ??
      createDeviceServices({
        // The app owns the settings document: the lock reads and writes its record through it.
        lockStore: {
          read: () => this.settings.lock && ($state.snapshot(this.settings.lock) as LockSettings),
          write: (lock) => this.updateSettings({ lock, lockEnabled: lock !== undefined }),
        },
      });
    if (options.today) this.today = options.today;
  }

  async init(): Promise<void> {
    const seed = this.options.seed ? getSeed(this.options.seed) : undefined;
    if (seed && !(await this.repository.hasBudget()) && !(await this.repository.loadDraft())) {
      if (seed.data) await this.repository.save(seed.data);
      if (seed.draft) await this.repository.saveDraft(seed.draft);
      if (seed.settings)
        await this.repository.saveSettings({ ...DEFAULT_SETTINGS, ...seed.settings });
    }
    if (seed?.today && !this.options.today) this.today = seed.today;
    this.settings = await this.repository.loadSettings();
    this.draft = await this.repository.loadDraft();
    const loaded = await this.repository.load();
    if (loaded.status === 'ok') {
      this.data = loaded.data;
      this.status = 'ready';
    } else if (loaded.status === 'empty') {
      this.data = undefined;
      this.status = 'ready';
    } else if (loaded.status === 'incompatible') {
      this.foundVersion = loaded.version;
      this.status = 'incompatible';
    } else this.status = 'corrupt';
    applyTheme(this.settings.theme);
  }

  /** The lock screen must cover the app (a lock is set and this session has not passed it). */
  get locked(): boolean {
    return this.settings.lock !== undefined && !this.unlocked;
  }
  /** Called once the PIN (or biometrics) was accepted, or right after the user created the lock. */
  unlock(): void {
    this.unlocked = true;
  }
  /** Covers the app again (it was hidden for a while). */
  relock(): void {
    this.unlocked = false;
  }

  get hasBudget(): boolean {
    return this.data !== undefined;
  }

  /** Applies a change to the budget, validates it, saves it, then publishes it to the screens. */
  async update(change: (data: BudgetData) => BudgetData): Promise<void> {
    if (!this.data) throw new Error('No budget to update');
    const next = change($state.snapshot(this.data) as BudgetData);
    await this.repository.save(next);
    this.data = next;
    cue('saved');
    this.onsaved?.();
  }

  /** Stores a complete budget (end of onboarding, restore, import). */
  async setData(data: BudgetData): Promise<void> {
    await this.repository.save(data);
    this.data = data;
    this.onsaved?.();
  }

  /** Shows a budget received from the online copy (already stored). */
  async receive(data: BudgetData): Promise<void> {
    // On a new device the budget replaces the onboarding under way; elsewhere a draft is a change still wanted.
    const first = this.data === undefined;
    this.data = data;
    if (first && this.draft) await this.clearDraft();
  }

  async updateSettings(change: Partial<AppSettings>): Promise<void> {
    this.settings = { ...this.settings, ...change };
    await this.repository.saveSettings($state.snapshot(this.settings) as AppSettings);
    if (change.theme) applyTheme(this.settings.theme);
  }

  async saveDraft(draft: Draft): Promise<void> {
    this.draft = draft;
    await this.repository.saveDraft(draft);
  }
  async clearDraft(): Promise<void> {
    this.draft = undefined;
    await this.repository.clearDraft();
  }

  /** Exports a backup file and remembers the day (for the "old backup" banner). */
  async exportBackup(): Promise<void> {
    if (!this.data) return;
    const text = createBackup($state.snapshot(this.data) as BudgetData, this.today);
    await this.device.files.exportFile(backupFileName(this.today), text, 'application/json');
    await this.updateSettings({ lastBackupDay: this.today });
    cue('success');
  }

  /** Reads a backup file without changing anything (for the preview screen). */
  inspect(text: string): BackupInspection {
    return inspectBackup(text);
  }

  /** Restores a backup: the previous budget is kept aside by the repository. */
  async restore(text: string): Promise<BackupInspection> {
    const result = await restoreBackup(text, this.repository);
    if (result.ok) {
      this.data = result.data;
      this.draft = undefined;
      await this.repository.clearDraft();
      this.onsaved?.();
    }
    return result;
  }

  /** How many times everything was deleted: what a screen kept in memory before belongs to someone else. */
  erasures = 0;

  /** Deletes everything stored on the device. */
  async deleteEverything(): Promise<void> {
    await this.repository.clearAll();
    this.data = undefined;
    this.draft = undefined;
    this.settings = { ...DEFAULT_SETTINGS };
    this.erasures++;
    this.onerased?.();
  }
}

let current: App | undefined;
export function setApp(app: App): void {
  current = app;
}
/** The running application (set once at start-up). */
export function getApp(): App {
  if (!current) throw new Error('App not started');
  return current;
}
