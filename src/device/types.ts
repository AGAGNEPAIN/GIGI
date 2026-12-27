import type { PinCheck, PinRecord } from './lock-core';

export type { PinCheck, PinRecord };

/** What the app asks of the device (lock, files), behind interfaces so that tests can replace it. */

/** What the lock needs to be switched on: the PIN is already hashed, the clear PIN never travels. */
export interface LockSetup {
  pin: PinRecord;
  /** WebAuthn credential created by `registerBiometric`, when the user also wants biometrics. */
  credentialId?: string;
}

/** The app lock: PIN (salted PBKDF2) plus optional WebAuthn, see lock-core.ts for the security model. */
export interface AppLock {
  isEnabled(): Promise<boolean>;
  /** Switches the lock on with a prepared setup (a lock needs a PIN: calling it without one throws). */
  enable(setup?: LockSetup): Promise<void>;
  /** Switches the lock off and forgets the PIN, the counters and the biometric credential. */
  disable(): Promise<void>;
  /** Asks for biometrics. True only when the user was verified; false when unavailable, cancelled or failed. */
  unlock(): Promise<boolean>;
  /** Hashes a PIN into a record (random salt). Nothing is stored. */
  createPin(pin: string): Promise<PinRecord>;
  /** Checks a PIN, counts failures and applies the delays (persisted). */
  verifyPin(pin: string): Promise<PinCheck>;
  /** Replaces the PIN of an enabled lock (the caller verified the old one). */
  replacePin(pin: PinRecord): Promise<void>;
  /** The device offers a verifying platform authenticator (Face ID, fingerprint). */
  biometricAvailable(): Promise<boolean>;
  /** Creates the biometric credential (needs a user gesture); undefined when cancelled or impossible. */
  registerBiometric(): Promise<string | undefined>;
  /** Attaches (or with undefined, removes) the biometric credential of an enabled lock. */
  setBiometric(credentialId: string | undefined): Promise<void>;
}

export interface FileSharing {
  /** Offers the file to the user as a download. */
  exportFile(name: string, content: string, mimeType: string): Promise<void>;
  /** The system share sheet accepts a file of this kind (Web Share API level 2). Absent: no sharing. */
  canShareFile?(name: string, mimeType: string): boolean;
  /**
   * Shares the file with the system share sheet. 'cancelled' when the user dismissed the sheet (not an error);
   * rejects when sharing is impossible or failed, so that the caller can fall back to `exportFile`.
   */
  shareFile?(name: string, content: string, mimeType: string): Promise<'shared' | 'cancelled'>;
  /** Opens a picker and returns the text content, or undefined if cancelled. */
  importFile(accept: string): Promise<{ name: string; content: string } | undefined>;
  /** Opens a picker and returns the raw file (for .xlsx, which is binary), or undefined if cancelled. */
  pickFile(accept: string): Promise<{ name: string; data: Blob } | undefined>;
}

export interface DeviceServices {
  lock: AppLock;
  sharing: FileSharing;
}
