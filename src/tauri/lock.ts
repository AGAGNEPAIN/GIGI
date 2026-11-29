import {
  browserCryptoDeps,
  checkPin,
  createPinRecord,
  isLockSettings,
  type CryptoDeps,
  type LockSettings,
  type PinCheck,
  type PinRecord,
} from './lock-core';
import type { AppLock, LockSetup } from './native';
import { BrowserWebAuthn, type WebAuthnApi } from './webauthn';

/**
 * Web implementation of the app lock. The security model (what it protects, what it does not) is written at the
 * top of lock-core.ts. The lock record lives in the settings document: this class reads and writes it through a
 * `LockStore` supplied by the app, so there is a single writer of that document.
 */
export interface LockStore {
  read(): LockSettings | undefined;
  write(lock: LockSettings | undefined): Promise<void>;
}

export class MemoryLockStore implements LockStore {
  private value: LockSettings | undefined;
  read() {
    return this.value;
  }
  async write(lock: LockSettings | undefined) {
    this.value = lock;
  }
}

export class WebAppLock implements AppLock {
  /** Serialises the operations that read, then write the record (two quick wrong PINs must both count). */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly store: LockStore,
    private readonly deps: CryptoDeps = browserCryptoDeps(),
    private readonly webauthn: WebAuthnApi = new BrowserWebAuthn(),
  ) {}

  private serial<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => undefined);
    return run;
  }

  async isEnabled(): Promise<boolean> {
    return this.store.read() !== undefined;
  }

  async enable(setup?: LockSetup): Promise<void> {
    if (!setup) throw new Error('A PIN is required to enable the lock');
    const lock: LockSettings = {
      kind: setup.credentialId ? 'biometric' : 'pin',
      ...setup.pin,
      credentialId: setup.credentialId,
      failedAttempts: 0,
    };
    if (!isLockSettings(lock)) throw new Error('Invalid PIN record');
    await this.serial(() => this.store.write(lock));
  }

  async disable(): Promise<void> {
    await this.serial(() => this.store.write(undefined));
  }

  async unlock(): Promise<boolean> {
    const lock = this.store.read();
    if (!lock || lock.kind !== 'biometric' || !lock.credentialId) return false;
    return this.webauthn.authenticate(lock.credentialId);
  }

  createPin(pin: string): Promise<PinRecord> {
    return createPinRecord(pin, this.deps);
  }

  verifyPin(pin: string): Promise<PinCheck> {
    return this.serial(async () => {
      const lock = this.store.read();
      if (!lock) return { ok: false, failedAttempts: 0, lockedForMs: 0 };
      const { result, next } = await checkPin(pin, lock, this.deps);
      if (next !== lock) await this.store.write(next);
      return result;
    });
  }

  replacePin(pin: PinRecord): Promise<void> {
    return this.serial(async () => {
      const lock = this.store.read();
      if (!lock) throw new Error('The lock is not enabled');
      await this.store.write({ ...lock, ...pin, failedAttempts: 0, lockedUntil: undefined });
    });
  }

  biometricAvailable(): Promise<boolean> {
    return this.webauthn.available();
  }

  registerBiometric(): Promise<string | undefined> {
    return this.webauthn.create();
  }

  setBiometric(credentialId: string | undefined): Promise<void> {
    return this.serial(async () => {
      const lock = this.store.read();
      if (!lock) throw new Error('The lock is not enabled');
      await this.store.write({
        ...lock,
        kind: credentialId ? 'biometric' : 'pin',
        credentialId,
      });
    });
  }
}
