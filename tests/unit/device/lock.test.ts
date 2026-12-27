import { describe, expect, it } from 'vitest';
import { createPinRecord, type CryptoDeps, type LockSettings } from '../../../src/device/lock-core';
import { MemoryLockStore, WebAppLock } from '../../../src/device/lock';
import type { WebAuthnApi } from '../../../src/device/webauthn';

function setup(opts: { available?: boolean; auth?: boolean; create?: string | undefined } = {}) {
  const d: CryptoDeps & { time: number } = {
    time: 1_000_000,
    subtle: globalThis.crypto.subtle,
    getRandomValues: (a) => globalThis.crypto.getRandomValues(a),
    now: () => d.time,
  };
  const calls = { create: 0, authenticate: [] as string[] };
  const webauthn: WebAuthnApi = {
    available: async () => opts.available ?? true,
    create: async () => {
      calls.create++;
      return 'create' in opts ? opts.create : 'cred-1';
    },
    authenticate: async (id) => {
      calls.authenticate.push(id);
      return opts.auth ?? true;
    },
  };
  const store = new MemoryLockStore();
  const lock = new WebAppLock(store, d, webauthn);
  return { d, store, lock, calls };
}
// A low iteration count keeps these tests fast; the real count is covered in lock-core.test.ts.
async function enabled(opts: Parameters<typeof setup>[0] = {}, credentialId?: string) {
  const s = setup(opts);
  const pin = await createPinRecord('1234', s.d, 1000);
  await s.lock.enable({ pin, credentialId });
  return s;
}

describe('WebAppLock', () => {
  it('is off until enabled with a PIN; enabling without one throws', async () => {
    const { lock } = setup();
    expect(await lock.isEnabled()).toBe(false);
    await expect(lock.enable()).rejects.toThrow();
    expect(await lock.isEnabled()).toBe(false);
  });

  it('enable stores a record with the hash and no clear PIN, and disable forgets everything', async () => {
    const { lock, store } = await enabled();
    expect(await lock.isEnabled()).toBe(true);
    const stored = store.read()!;
    expect(stored).toMatchObject({ kind: 'pin', failedAttempts: 0, iterations: 1000 });
    expect(JSON.stringify(stored)).not.toContain('1234');
    await lock.disable();
    expect(await lock.isEnabled()).toBe(false);
    expect(store.read()).toBeUndefined();
  });

  it('verifyPin: right and wrong PINs, counters persisted in the store', async () => {
    const { lock, store } = await enabled();
    expect(await lock.verifyPin('0000')).toEqual({ ok: false, failedAttempts: 1, lockedForMs: 0 });
    expect(store.read()!.failedAttempts).toBe(1);
    expect(await lock.verifyPin('1234')).toEqual({ ok: true });
    expect(store.read()!.failedAttempts).toBe(0);
  });

  it('five wrong PINs start the delay, which a new lock object on the same store still honours', async () => {
    const { lock, store, d } = await enabled();
    for (let i = 0; i < 4; i++) await lock.verifyPin('0000');
    expect(await lock.verifyPin('0000')).toEqual({
      ok: false,
      failedAttempts: 5,
      lockedForMs: 30_000,
    });
    // "Reload": a fresh service over the persisted record.
    const again = new WebAppLock(store, d);
    expect(await again.verifyPin('1234')).toMatchObject({ ok: false, lockedForMs: 30_000 });
    d.time += 30_001;
    expect(await again.verifyPin('1234')).toEqual({ ok: true });
  });

  it('two attempts started together are both counted', async () => {
    const { lock, store } = await enabled();
    await Promise.all([lock.verifyPin('0000'), lock.verifyPin('1111')]);
    expect(store.read()!.failedAttempts).toBe(2);
  });

  it('verifyPin on a disabled lock never succeeds', async () => {
    const { lock } = setup();
    expect((await lock.verifyPin('1234')).ok).toBe(false);
  });

  it('replacePin changes the PIN and clears the delay; the biometric credential stays', async () => {
    const { lock, store, d } = await enabled({}, 'cred-1');
    for (let i = 0; i < 5; i++) await lock.verifyPin('0000');
    await lock.replacePin(await createPinRecord('9876', d, 1000));
    expect(store.read()).toMatchObject({
      kind: 'biometric',
      credentialId: 'cred-1',
      failedAttempts: 0,
    });
    expect((await lock.verifyPin('1234')).ok).toBe(false);
    expect(await lock.verifyPin('9876')).toEqual({ ok: true });
  });

  it('biometrics: unlock asks the authenticator for the stored credential only', async () => {
    const { lock, calls } = await enabled({ auth: true }, 'cred-1');
    expect(await lock.unlock()).toBe(true);
    expect(calls.authenticate).toEqual(['cred-1']);
  });

  it('biometrics: a failed or cancelled prompt is just false', async () => {
    const { lock } = await enabled({ auth: false }, 'cred-1');
    expect(await lock.unlock()).toBe(false);
  });

  it('biometrics: with a PIN-only lock, unlock is false and the authenticator is not asked', async () => {
    const { lock, calls } = await enabled();
    expect(await lock.unlock()).toBe(false);
    expect(calls.authenticate).toEqual([]);
  });

  it('setBiometric attaches and removes the credential (kind follows)', async () => {
    const { lock, store } = await enabled();
    await lock.setBiometric('cred-9');
    expect(store.read()).toMatchObject({ kind: 'biometric', credentialId: 'cred-9' });
    await lock.setBiometric(undefined);
    expect(store.read()).toMatchObject({ kind: 'pin' });
    expect(store.read()!.credentialId).toBeUndefined();
  });

  it('enable with a credential makes a biometric lock', async () => {
    const { store } = await enabled({}, 'cred-1');
    expect((store.read() as LockSettings).kind).toBe('biometric');
  });

  it('biometricAvailable and registerBiometric go through the adapter', async () => {
    const a = setup({ available: false, create: undefined });
    expect(await a.lock.biometricAvailable()).toBe(false);
    expect(await a.lock.registerBiometric()).toBeUndefined();
    const b = setup({ available: true });
    expect(await b.lock.biometricAvailable()).toBe(true);
    expect(await b.lock.registerBiometric()).toBe('cred-1');
  });
});
