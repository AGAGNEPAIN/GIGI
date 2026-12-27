import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  FREE_ATTEMPTS,
  LOCKOUT_STEPS_MS,
  PBKDF2_ITERATIONS,
  bytesToBase64,
  base64ToBytes,
  checkPin,
  createPinRecord,
  isLockSettings,
  isValidPin,
  lockoutDelayMs,
  matchesPin,
  remainingLockoutMs,
  timingSafeEqual,
  type CryptoDeps,
  type LockSettings,
} from '../../../src/device/lock-core';
import { TEST_LOCK, TEST_LOCK_PIN } from '../../../src/ui/screens/lock/seeds';

// Fast tests: few iterations. The real count is checked once, below.
const FAST = 1000;

function deps(start = 1_000_000): CryptoDeps & { time: number } {
  let counter = 0;
  const d = {
    time: start,
    subtle: globalThis.crypto.subtle,
    getRandomValues: (a: Uint8Array<ArrayBuffer>) => {
      for (let i = 0; i < a.length; i++) a[i] = (counter++ * 37 + 11) & 0xff;
      return a;
    },
    now: () => d.time,
  };
  return d;
}

async function lockFor(pin: string, d: CryptoDeps): Promise<LockSettings> {
  return {
    kind: 'pin',
    ...(await createPinRecord(pin, d, FAST)),
    failedAttempts: 0,
  };
}

describe('PIN hashing', () => {
  it('uses at least 210 000 iterations and a 16-byte salt by default', async () => {
    expect(PBKDF2_ITERATIONS).toBeGreaterThanOrEqual(210_000);
    const d = deps();
    const record = await createPinRecord('1234', d);
    expect(record.iterations).toBe(PBKDF2_ITERATIONS);
    expect(base64ToBytes(record.salt)).toHaveLength(16);
    expect(base64ToBytes(record.hash)).toHaveLength(32);
  });

  it('never contains the PIN', async () => {
    const record = await createPinRecord('4821', deps(), FAST);
    expect(JSON.stringify(record)).not.toContain('4821');
  });

  it('accepts the right PIN and refuses the others', async () => {
    const d = deps();
    const record = await createPinRecord('1234', d, FAST);
    expect(await matchesPin('1234', record, d)).toBe(true);
    expect(await matchesPin('1235', record, d)).toBe(false);
    expect(await matchesPin('123', record, d)).toBe(false);
    expect(await matchesPin('12345', record, d)).toBe(false);
    expect(await matchesPin('abcd', record, d)).toBe(false);
  });

  it('salts: the same PIN gives different records', async () => {
    const a = await createPinRecord('1234', deps(), FAST);
    const d2 = deps();
    d2.getRandomValues = (x) => x.fill(7);
    const b = await createPinRecord('1234', d2, FAST);
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });

  it('refuses to hash something that is not 4 digits', async () => {
    await expect(createPinRecord('12', deps(), FAST)).rejects.toThrow();
    await expect(createPinRecord('12ab', deps(), FAST)).rejects.toThrow();
  });

  it('a malformed record never matches (fails closed)', async () => {
    const d = deps();
    const good = await createPinRecord('1234', d, FAST);
    expect(await matchesPin('1234', { ...good, hash: '!!!not base64' }, d)).toBe(false);
    expect(await matchesPin('1234', { ...good, iterations: 0 }, d)).toBe(false);
    expect(await matchesPin('1234', { ...good, iterations: 1.5 }, d)).toBe(false);
    expect(await matchesPin('1234', {} as never, d)).toBe(false);
  });

  it('the test seed record is the hash of the test PIN, with the real iteration count', async () => {
    expect(await matchesPin(TEST_LOCK_PIN, TEST_LOCK, deps())).toBe(true);
    expect(await matchesPin('0000', TEST_LOCK, deps())).toBe(false);
    expect(TEST_LOCK.iterations).toBeGreaterThanOrEqual(210_000);
  });

  it('isValidPin: exactly four ASCII digits', () => {
    fc.assert(fc.property(fc.string(), (s) => isValidPin(s) === /^[0-9]{4}$/.test(s)));
    expect(isValidPin('0000')).toBe(true);
    expect(isValidPin('１２３４')).toBe(false);
  });
});

describe('constant-time comparison and base64', () => {
  it('compares bytes', () => {
    expect(timingSafeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(timingSafeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
    expect(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3]))).toBe(false);
  });
  it('agrees with ===  on random arrays', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 8 }), fc.uint8Array({ maxLength: 8 }), (a, b) => {
        const same = a.length === b.length && a.every((v, i) => v === b[i]);
        expect(timingSafeEqual(a, b)).toBe(same);
      }),
    );
  });
  it('base64 round-trips', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 40 }), (a) => {
        expect([...base64ToBytes(bytesToBase64(a))]).toEqual([...a]);
      }),
    );
  });
});

describe('delays', () => {
  it('are free for the first 4 wrong PINs, then 30 s, 1 min, 5 min, 15 min, 1 h (and stay at 1 h)', () => {
    expect(FREE_ATTEMPTS).toBe(5);
    for (let n = 0; n < 5; n++) expect(lockoutDelayMs(n)).toBe(0);
    expect([5, 6, 7, 8, 9, 10, 50].map(lockoutDelayMs)).toEqual([
      30_000, 60_000, 300_000, 900_000, 3_600_000, 3_600_000, 3_600_000,
    ]);
  });
  it('never decrease', () => {
    fc.assert(fc.property(fc.nat(100), (n) => lockoutDelayMs(n + 1) >= lockoutDelayMs(n)));
  });
  it('remainingLockoutMs: counts down, never negative, capped against a tampered deadline', () => {
    expect(remainingLockoutMs({}, 1000)).toBe(0);
    expect(remainingLockoutMs({ lockedUntil: 5000 }, 1000)).toBe(4000);
    expect(remainingLockoutMs({ lockedUntil: 5000 }, 9000)).toBe(0);
    expect(remainingLockoutMs({ lockedUntil: 10 ** 15 }, 0)).toBe(
      LOCKOUT_STEPS_MS[LOCKOUT_STEPS_MS.length - 1],
    );
  });
});

describe('checkPin: counting and delays', () => {
  it('a right PIN resets the counters', async () => {
    const d = deps();
    const lock = { ...(await lockFor('1234', d)), failedAttempts: 3 };
    const { result, next } = await checkPin('1234', lock, d);
    expect(result).toEqual({ ok: true });
    expect(next.failedAttempts).toBe(0);
    expect(next.lockedUntil).toBeUndefined();
  });

  it('wrong PINs are counted, free up to the 4th, the 5th starts a 30 s delay', async () => {
    const d = deps();
    let lock = await lockFor('1234', d);
    for (let n = 1; n <= 4; n++) {
      const r = await checkPin('0000', lock, d);
      expect(r.result).toEqual({ ok: false, failedAttempts: n, lockedForMs: 0 });
      lock = r.next;
    }
    const fifth = await checkPin('0000', lock, d);
    expect(fifth.result).toEqual({ ok: false, failedAttempts: 5, lockedForMs: 30_000 });
    expect(fifth.next.lockedUntil).toBe(d.time + 30_000);
  });

  it('during the delay even the right PIN is refused, and nothing is counted', async () => {
    const d = deps();
    let lock = { ...(await lockFor('1234', d)), failedAttempts: 4 };
    lock = (await checkPin('0000', lock, d)).next; // 5th wrong
    d.time += 10_000;
    const during = await checkPin('1234', lock, d);
    expect(during.result).toEqual({ ok: false, failedAttempts: 5, lockedForMs: 20_000 });
    expect(during.next).toBe(lock);
  });

  it('after the delay the next wrong PIN raises it: 1 min, then 5 min', async () => {
    const d = deps();
    let lock = { ...(await lockFor('1234', d)), failedAttempts: 4 };
    lock = (await checkPin('0000', lock, d)).next;
    d.time += 30_001;
    const sixth = await checkPin('0000', lock, d);
    expect(sixth.result).toMatchObject({ failedAttempts: 6, lockedForMs: 60_000 });
    d.time += 60_001;
    const seventh = await checkPin('0000', sixth.next, d);
    expect(seventh.result).toMatchObject({ failedAttempts: 7, lockedForMs: 300_000 });
  });

  it('after the delay the right PIN opens and resets', async () => {
    const d = deps();
    let lock = { ...(await lockFor('1234', d)), failedAttempts: 4 };
    lock = (await checkPin('0000', lock, d)).next;
    d.time += 30_001;
    const ok = await checkPin('1234', lock, d);
    expect(ok.result).toEqual({ ok: true });
    expect(ok.next).toMatchObject({ failedAttempts: 0 });
    expect(ok.next.lockedUntil).toBeUndefined();
  });

  it('the state survives a JSON round trip (a reload does not reset the delay)', async () => {
    const d = deps();
    let lock = { ...(await lockFor('1234', d)), failedAttempts: 4 };
    lock = (await checkPin('0000', lock, d)).next;
    const reloaded = JSON.parse(JSON.stringify(lock)) as LockSettings;
    d.time += 5_000;
    const r = await checkPin('1234', reloaded, d);
    expect(r.result).toEqual({ ok: false, failedAttempts: 5, lockedForMs: 25_000 });
  });
});

describe('isLockSettings', () => {
  it('accepts a complete record and refuses damaged ones', async () => {
    const good = await lockFor('1234', deps());
    expect(isLockSettings(good)).toBe(true);
    expect(isLockSettings({ ...good, kind: 'other' })).toBe(false);
    expect(isLockSettings({ ...good, failedAttempts: 'x' })).toBe(false);
    expect(isLockSettings({ ...good, credentialId: 5 })).toBe(false);
    expect(isLockSettings(null)).toBe(false);
    expect(isLockSettings({})).toBe(false);
  });
});
