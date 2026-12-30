import type { BudgetData } from '../../engine';
import { syncBudget, type Keep, type SyncOutcome } from '../../sync/sync-core';
import { CloudError, type Account, type Cloud } from '../../sync/types';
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
  /** Another account than the one of this budget just signed in, and has none online: the user must agree to send it. */
  switching = $state.raw<Account | undefined>(undefined);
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

  /**
   * Signs in and switches the sync on. Resolves to undefined when it worked, when the user gave up, or when they
   * must first agree to send the budget to another account (`switching`).
   */
  async signIn(): Promise<SignInProblem | undefined> {
    const known = await this.app.repository.loadSync();
    try {
      const cloud = await this.getCloud();
      const account = await cloud.signIn();
      if (!account) return undefined;
      // Refused accounts are found out here, before anything is switched on.
      const remote = await cloud.remote(account.uid).read();
      // With a budget on both sides, the exchange asks which one to keep.
      if (known && known.uid !== account.uid && !remote && this.app.hasBudget) {
        this.switching = account;
        return undefined;
      }
      if (known?.uid !== account.uid)
        await this.app.repository.saveSync({ ...account, revision: 0 });
      this.email = account.email;
    } catch (e) {
      const kind = e instanceof CloudError ? e.kind : 'other';
      if (kind === 'denied') await this.leaveSession('discard');
      else if (!known) await this.leaveSession();
      return kind;
    }
    this.gone = false;
    this.status = 'syncing';
    await this.run();
    return undefined;
  }

  /** The user agreed: the budget of this device now belongs to the account that just signed in. */
  async confirmSwitch(): Promise<void> {
    const account = this.switching;
    if (!account) return;
    await this.app.repository.saveSync({ ...account, revision: 0 });
    this.switching = undefined;
    this.email = account.email;
    this.status = 'syncing';
    await this.run();
  }

  /** The user refused: nothing was sent, and the sync still waits for the first account. */
  async cancelSwitch(): Promise<void> {
    this.switching = undefined;
    await this.leaveSession('discard');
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

  /**
   * Signs out and takes the budget off this device, once the online copy is up to date. False when that could not be
   * checked: nothing is erased then.
   */
  async signOut(): Promise<boolean> {
    await this.running;
    await this.run();
    if (this.status !== 'ready') return false;
    // Tells `onerased`, which ends the session.
    await this.app.deleteEverything();
    return true;
  }

  /**
   * Deletes the online copy and the account; the budget stays on this device. False when the user gave up. Throws
   * when the deletion failed.
   */
  async deleteAccount(): Promise<boolean> {
    const cloud = await this.getCloud();
    if (!(await cloud.deleteAccount())) return false;
    await this.stop();
    return true;
  }

  /** Switches the sync off on this device. The budget stays here. */
  private async stop(): Promise<void> {
    await this.app.repository.clearSync();
    await this.forget();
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
    this.switching = undefined;
    if (wasOn) await this.leaveSession();
  }

  private async leaveSession(how: 'signOut' | 'discard' = 'signOut'): Promise<void> {
    try {
      await (await this.getCloud())[how]();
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
