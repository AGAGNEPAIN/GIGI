import type { PinCheck } from '../../../tauri/native';

/** Unit and count of a delay, for messages ("30 s", "5 min", "1 h"). Rounds up so it never says 0. */
export function delayParts(ms: number): { key: string; count: number } {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  if (seconds < 60) return { key: 'lock.time.seconds', count: seconds };
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return { key: 'lock.time.minutes', count: minutes };
  return { key: 'lock.time.hours', count: Math.ceil(minutes / 60) };
}

/** Wrong PINs allowed before the first pause (kept in sync with lock-core's FREE_ATTEMPTS). */
export function attemptsLeft(failedAttempts: number, freeAttempts: number): number {
  return Math.max(0, freeAttempts - failedAttempts);
}

/** What the lock screen says after a check: the message key and its count, or nothing for success. */
export function failureMessage(
  check: PinCheck,
  freeAttempts: number,
): { key: string; count?: number; paused: boolean } | undefined {
  if (check.ok) return undefined;
  if (check.lockedForMs > 0) return { key: 'lock.error.wait', paused: true };
  const left = attemptsLeft(check.failedAttempts, freeAttempts);
  return left > 0
    ? { key: 'lock.error.wrongLeft', count: left, paused: false }
    : { key: 'lock.error.wrong', paused: false };
}
