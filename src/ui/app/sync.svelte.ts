import type { BudgetData } from '../../engine';
import { syncBudget, type Keep, type SyncOutcome } from '../../sync/sync-core';
import { CloudError, type Cloud } from '../../sync/types';
import type { App } from './app.svelte';
import { deviceNow } from './clock';

export type SyncStatus =
  | 'off'
  /** Both copies are the same. */
  | 'ready'
  | 'syncing'
  | 'offline'
  /** Both copies changed: the user must choose. */
  | 'conflict'
  /** The Google session ended: the user must sign in again. */
  | 'signed-out'
  /** The online copy needs a newer version of the app. */
  | 'newer-version'
  | 'error';

/** What went wrong while switching the sync on. */
export type SignInProblem = 'offline' | 'denied' | 'blocked' | 'other';

export interface Conflict {
  data: BudgetData;
  revision: number;
  savedAt: string;
}

/** Several changes in a row (a form, then a balance) leave in one go. */
const SAVE_DELAY_MS = 1500;

export type CloudLoader = () => Promise<Cloud>;

/**
 * Keeps the budget of this device and the online copy together, in the background: at start-up, after each change,
 * when the app comes back to the front and when the network returns. Off until the user signs in: nothing is loaded
 * and no request is made before that.
 */
export class SyncState {
  status = $state<SyncStatus>('off');
  email = $state('');
  lastSavedAt = $state<string | undefined>(undefined);
  conflict = $state.raw<Conflict | undefined>(undefined);
  /** The sync stopped because the online copy was deleted from another device. */
  gone = $state(false);

  private cloud: Promise<Cloud> | undefined;
  private running: Promise<void> | undefined;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly app: App,
    private readonly loadCloud: CloudLoader,
  ) {}

  get on(): boolean {
    return this.status !== 'off';
  }

  /** Waiting for the user: shown on the home screen too. */
  get needsUser(): boolean {
    return ['conflict', 'signed-out', 'newer-version'].includes(this.status);
  }

  /** Reads whether the sync is on, then listens to the app. Returns the cleanup. */
  async start(target: Window = window): Promise<() => void> {
    this.app.onsaved = () => this.soon();
    this.app.onerased = () => void this.forget();
    const onvisible = (): void => {
      // Leaving: what is waiting goes now. Coming back: another device may have changed the budget.
      if (target.document.visibilityState === 'visible' || this.timer) void this.run();
    };
    const ononline = (): void => void this.run();
    target.document.addEventListener('visibilitychange', onvisible);
    target.addEventListener('online', ononline);
    const record = await this.app.repository.loadSync();
    if (record) {
      this.email = record.email;
      this.lastSavedAt = record.savedAt;
      this.status = 'syncing';
      void this.run();
    }
    return () => {
      clearTimeout(this.timer);
      target.document.removeEventListener('visibilitychange', onvisible);
      target.removeEventListener('online', ononline);
    };
  }

  /** Loads the sign-in ahead of the tap: a browser only opens its window right after a gesture. */
  async prepare(): Promise<void> {
    await this.getCloud();
  }

  /** Signs in and switches the sync on. Resolves to undefined when it worked or the user gave up. */
  async signIn(): Promise<SignInProblem | undefined> {
    const known = await this.app.repository.loadSync();
    try {
      const cloud = await this.getCloud();
      const account = await cloud.signIn();
      if (!account) return undefined;
      // Refused accounts are found out here, before anything is switched on.
      await cloud.remote(account.uid).read();
      if (known?.uid !== account.uid)
        await this.app.repository.saveSync({ ...account, revision: 0 });
      this.email = account.email;
    } catch (e) {
      if (!known) await this.leaveSession();
      return e instanceof CloudError ? e.kind : 'other';
    }
    this.gone = false;
    this.status = 'syncing';
    await this.run();
    return undefined;
  }

  /** Exchanges now. Calls made meanwhile are served by one more pass. */
  async run(resolution?: Keep): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.running) {
      this.again = true;
      await this.running;
      return;
    }
    this.running = this.pass(resolution);
    try {
      await this.running;
    } finally {
      this.running = undefined;
    }
    if (this.again) {
      this.again = false;
      await this.run();
    }
  }

  /** Ends a conflict by keeping one copy. */
  async resolve(keep: Keep): Promise<void> {
    await this.running;
    await this.run(keep);
  }

  /** Switches the sync off on this device. The budget stays here, and the online copy stays online. */
  async stop(): Promise<void> {
    await this.app.repository.clearSync();
    await this.forget();
  }

  /** Deletes the online copy, then switches the sync off. Throws when the copy could not be deleted. */
  async deleteOnlineCopy(): Promise<void> {
    const record = await this.app.repository.loadSync();
    if (!record) return;
    await this.running;
    const cloud = await this.getCloud();
    await cloud.remote(record.uid).remove();
    await this.stop();
  }

  private soon(): void {
    if (!this.on) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), SAVE_DELAY_MS);
  }

  private async pass(keep?: Keep): Promise<void> {
    const { repository } = this.app;
    const record = await repository.loadSync();
    // A budget this version cannot read must not travel, nor be replaced.
    if (!record || this.app.status !== 'ready') return;
    if (this.status !== 'conflict' || keep) this.status = 'syncing';
    try {
      const cloud = await this.getCloud();
      const account = await cloud.account();
      if (account?.uid !== record.uid) {
        this.status = 'signed-out';
        return;
      }
      const shown = this.conflict;
      const resolution =
        keep && shown ? { keep, revision: shown.revision, savedAt: shown.savedAt } : undefined;
      const outcome = await syncBudget(repository, cloud.remote(record.uid), deviceNow, resolution);
      await this.show(outcome);
    } catch (e) {
      // Switched off meanwhile: there is nothing left to report.
      if (!(await repository.loadSync())) return;
      this.status = e instanceof CloudError && e.kind === 'offline' ? 'offline' : 'error';
    }
  }

  private async show(outcome: SyncOutcome): Promise<void> {
    if (outcome.kind === 'off') return;
    this.conflict = undefined;
    switch (outcome.kind) {
      case 'conflict':
        this.conflict = {
          data: outcome.data,
          revision: outcome.remote.revision,
          savedAt: outcome.remote.savedAt,
        };
        this.status = 'conflict';
        return;
      case 'newer-version':
        this.status = 'newer-version';
        return;
      case 'unreadable':
        this.status = 'error';
        return;
      case 'gone':
        await this.stop();
        this.gone = true;
        return;
      case 'received':
        await this.app.receive(outcome.data);
    }
    const record = await this.app.repository.loadSync();
    if (!record) return;
    this.lastSavedAt = record.savedAt;
    this.status = 'ready';
  }

  /** Back to "off" on screen, and out of the Google session. */
  private async forget(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    const wasOn = this.on;
    this.status = 'off';
    this.email = '';
    this.lastSavedAt = undefined;
    this.conflict = undefined;
    if (wasOn) await this.leaveSession();
  }

  private async leaveSession(): Promise<void> {
    try {
      await (await this.getCloud()).signOut();
    } catch {
      // the session alone gives nothing away: the budget no longer travels
    }
  }

  private getCloud(): Promise<Cloud> {
    this.cloud ??= this.loadCloud().catch((e: unknown) => {
      // A failed download (no network) can be tried again.
      this.cloud = undefined;
      throw e;
    });
    return this.cloud;
  }
}

let current: SyncState | undefined;
export function setSync(sync: SyncState): void {
  current = sync;
}
/** The running sync (set once at start-up). */
export function getSync(): SyncState {
  if (!current) throw new Error('Sync not started');
  return current;
}
