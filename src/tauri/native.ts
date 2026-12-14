import type { PinCheck, PinRecord } from './lock-core';

export type { PinCheck, PinRecord };

/** Native capability interfaces. Each has a web implementation (web.ts); Tauri replaces them in phase 6. */

export type NotificationPermission = 'granted' | 'denied' | 'not-requested';

export interface Notifications {
  permission(): Promise<NotificationPermission>;
  /** Call only after explaining the request to the user. The web build needs none and answers 'granted'. */
  requestPermission(): Promise<NotificationPermission>;
  scheduleMonthlyReminder(dayOfMonth: number, message: string): Promise<void>;
  cancelReminder(): Promise<void>;
}

/** What the lock needs to be switched on: the PIN is already hashed, the clear PIN never travels. */
export interface LockSetup {
  pin: PinRecord;
  /** WebAuthn credential created by `registerBiometric`, when the user also wants biometrics. */
  credentialId?: string;
}

/**
 * The app lock. Web: PIN (salted PBKDF2) plus optional WebAuthn, see lock-core.ts for the security model.
 * Native (Tauri, phase 6): the same interface backed by the OS keystore and biometric prompt.
 */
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
  /** Offers the file to the user (download on the web, native share sheet on mobile). */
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

export interface NativeServices {
  notifications: Notifications;
  lock: AppLock;
  sharing: FileSharing;
}
