/**
 * App lock: pure PIN and rate-limit logic (no storage, no UI, no browser API except WebCrypto passed in).
 *
 * SECURITY MODEL (read this before changing anything)
 * - The PIN is never stored. We store a salted PBKDF2-SHA-256 hash (>= 210 000 iterations, random 16-byte salt) in
 *   the settings document, and compare hashes in constant time.
 * - A wrong PIN is counted. From the 5th wrong PIN in a row, the next attempts are refused for an increasing delay
 *   (30 s, 1 min, 5 min, 15 min, 1 h). Counter and deadline are persisted, so a reload does not reset them.
 * - This protects against CASUAL ACCESS on a phone that is unlocked (a child, a colleague, a curious friend).
 *   It does NOT encrypt the data at rest: the budget stays readable in the browser storage, and someone who can open
 *   the browser developer tools, copy the storage, or edit the settings document or the device clock can bypass it.
 *   A 4-digit PIN has only 10 000 values: offline, the hash can be brute-forced in seconds. Do not present it as
 *   encryption.
 * - It does not protect the online copy: that one belongs to the Google account. Someone who can use this account on
 *   the phone can erase the device ("Code oublié ?") or open another browser, sign in, and get the budget back.
 * - The "unlocked" flag lives in memory only (one session). It is a local convenience gate, never persisted.
 */

export const PIN_LENGTH = 4;
export const PBKDF2_ITERATIONS = 210_000;
export const SALT_BYTES = 16;
const HASH_BITS = 256;
/** Wrong PINs allowed before the delays start. */
export const FREE_ATTEMPTS = 5;
/** Delay applied after the 5th, 6th, 7th... wrong PIN in a row; the last value repeats. */
export const LOCKOUT_STEPS_MS = [30_000, 60_000, 300_000, 900_000, 3_600_000] as const;
/** The app locks again when it comes back after being hidden for longer than this. */
export const RELOCK_AFTER_MS = 30_000;

export interface PinRecord {
  /** Base64. */
  salt: string;
  /** Base64 of the PBKDF2 output. */
  hash: string;
  iterations: number;
}

/** What is persisted in the settings document (AppSettings.lock). */
export interface LockSettings extends PinRecord {
  /** 'biometric' = PIN plus a WebAuthn platform credential; the PIN stays the fallback. */
  kind: 'pin' | 'biometric';
  /** Base64url id of the WebAuthn credential (present when kind is 'biometric'). */
  credentialId?: string;
  /** Wrong PINs in a row. */
  failedAttempts: number;
  /** Epoch ms until which PIN attempts are refused. */
  lockedUntil?: number;
}

export interface CryptoDeps {
  subtle: SubtleCrypto;
  getRandomValues: (array: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>;
  /** Epoch ms. */
  now: () => number;
}

export function browserCryptoDeps(): CryptoDeps {
  return {
    subtle: globalThis.crypto.subtle,
    getRandomValues: (a) => globalThis.crypto.getRandomValues(a),
    now: () => Date.now(),
  };
}

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
export function base64ToBytes(text: string): Uint8Array<ArrayBuffer> {
  const s = atob(text);
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Compares two byte arrays in time that depends only on their length. */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

async function derive(
  pin: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  subtle: SubtleCrypto,
): Promise<Uint8Array> {
  const key = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    HASH_BITS,
  );
  return new Uint8Array(bits);
}

/** Hashes a PIN with a new random salt. The caller must drop the clear PIN right after. */
export async function createPinRecord(
  pin: string,
  deps: CryptoDeps,
  iterations = PBKDF2_ITERATIONS,
): Promise<PinRecord> {
  if (!isValidPin(pin)) throw new Error('A PIN is 4 digits');
  const salt = deps.getRandomValues(new Uint8Array(new ArrayBuffer(SALT_BYTES)));
  const hash = await derive(pin, salt, iterations, deps.subtle);
  return { salt: bytesToBase64(salt), hash: bytesToBase64(hash), iterations };
}

export function isPinRecord(value: unknown): value is PinRecord {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.salt === 'string' &&
    typeof r.hash === 'string' &&
    typeof r.iterations === 'number' &&
    Number.isInteger(r.iterations) &&
    r.iterations >= 1 &&
    r.iterations <= 10_000_000
  );
}

/** True when the PIN matches the record. A malformed record never matches. */
export async function matchesPin(
  pin: string,
  record: PinRecord,
  deps: Pick<CryptoDeps, 'subtle'>,
): Promise<boolean> {
  if (!isValidPin(pin) || !isPinRecord(record)) return false;
  try {
    const hash = await derive(pin, base64ToBytes(record.salt), record.iterations, deps.subtle);
    return timingSafeEqual(hash, base64ToBytes(record.hash));
  } catch {
    return false;
  }
}

/** Refusal delay after `failed` wrong PINs in a row (0 while attempts are free). */
export function lockoutDelayMs(failed: number): number {
  if (failed < FREE_ATTEMPTS) return 0;
  return LOCKOUT_STEPS_MS[Math.min(failed - FREE_ATTEMPTS, LOCKOUT_STEPS_MS.length - 1)]!;
}

/** Milliseconds left before a PIN may be tried again (0 when attempts are allowed). */
export function remainingLockoutMs(lock: Pick<LockSettings, 'lockedUntil'>, now: number): number {
  if (lock.lockedUntil === undefined) return 0;
  // A deadline absurdly far in the future (clock moved back, edited value) is capped to the longest delay.
  const left = lock.lockedUntil - now;
  return Math.min(Math.max(left, 0), LOCKOUT_STEPS_MS[LOCKOUT_STEPS_MS.length - 1]!);
}

export type PinCheck = { ok: true } | { ok: false; failedAttempts: number; lockedForMs: number };

/**
 * Checks a PIN against the lock and returns the next state to persist. While the delay runs the PIN is not even
 * looked at (and not counted). Pure: the caller persists `next`.
 */
export async function checkPin(
  pin: string,
  lock: LockSettings,
  deps: CryptoDeps,
): Promise<{ result: PinCheck; next: LockSettings }> {
  const now = deps.now();
  const waiting = remainingLockoutMs(lock, now);
  if (waiting > 0)
    return {
      result: { ok: false, failedAttempts: lock.failedAttempts, lockedForMs: waiting },
      next: lock,
    };
  if (await matchesPin(pin, lock, deps)) {
    return { result: { ok: true }, next: { ...lock, failedAttempts: 0, lockedUntil: undefined } };
  }
  const failedAttempts = lock.failedAttempts + 1;
  const delay = lockoutDelayMs(failedAttempts);
  const next: LockSettings = {
    ...lock,
    failedAttempts,
    lockedUntil: delay > 0 ? now + delay : undefined,
  };
  return { result: { ok: false, failedAttempts, lockedForMs: delay }, next };
}

/** Shape check for a stored lock (a damaged value must fail closed, never open the app). */
export function isLockSettings(value: unknown): value is LockSettings {
  if (!isPinRecord(value)) return false;
  const r = value as unknown as Record<string, unknown>;
  return (
    (r.kind === 'pin' || r.kind === 'biometric') &&
    typeof r.failedAttempts === 'number' &&
    (r.credentialId === undefined || typeof r.credentialId === 'string')
  );
}
