import { fictionalBudget } from '../../../demo/fiction';
import { PBKDF2_ITERATIONS, type LockSettings } from '../../../device/lock-core';
import { registerSeed } from '../../app/seeds';
import { mockupAnswers } from '../onboarding/seeds';

/**
 * TEST ONLY. The lock record of the PIN "1234" with a fixed salt, so that a test (or a demo) can start with the
 * lock already set. It is reachable only through `?seed=locked` in test builds; no real install ever gets it. A unit
 * test checks that it still matches "1234".
 */
export const TEST_LOCK_PIN = '1234';
export const TEST_LOCK: LockSettings = {
  kind: 'pin',
  salt: 'Z2lnaS10ZXN0LXNhbHQtMQ==',
  hash: 'zeeTBt/OHMbXAUiFlvTUS89Pgolw0NAVPY8v8ffvz4o=',
  iterations: PBKDF2_ITERATIONS,
  failedAttempts: 0,
};

registerSeed('locked', () => ({
  data: fictionalBudget(),
  today: '2026-11-28',
  settings: { lockEnabled: true, lock: { ...TEST_LOCK } },
}));

/** The onboarding at the lock step with a code already created (only its hash is in the draft). */
registerSeed('draft-lock-ready', () => {
  const pin = { salt: TEST_LOCK.salt, hash: TEST_LOCK.hash, iterations: TEST_LOCK.iterations };
  return {
    today: '2026-11-28',
    draft: {
      step: 'lock',
      state: { ...mockupAnswers(), lock: 'pin', lockSetup: { pin } },
    },
  };
});
