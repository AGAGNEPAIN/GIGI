import { describe, expect, it } from 'vitest';
import { lockFr } from '../../../../src/ui/screens/lock/messages';
import { delayParts, failureMessage } from '../../../../src/ui/screens/lock/view-model';
import { autoLock } from '../../../../src/ui/app/auto-lock';
import { RELOCK_AFTER_MS } from '../../../../src/device/lock-core';
import {
  sanitizeState,
  skipStep,
  initialState,
} from '../../../../src/ui/screens/onboarding/onboarding-state';

describe('delayParts', () => {
  it('rounds up and picks the unit', () => {
    expect(delayParts(30_000)).toEqual({ key: 'lock.time.seconds', count: 30 });
    expect(delayParts(29_001)).toEqual({ key: 'lock.time.seconds', count: 30 });
    expect(delayParts(1)).toEqual({ key: 'lock.time.seconds', count: 1 });
    expect(delayParts(60_000)).toEqual({ key: 'lock.time.minutes', count: 1 });
    expect(delayParts(300_000)).toEqual({ key: 'lock.time.minutes', count: 5 });
    expect(delayParts(3_600_000)).toEqual({ key: 'lock.time.hours', count: 1 });
  });
});

describe('failureMessage', () => {
  it('says how many tries are left, then that a pause started', () => {
    expect(failureMessage({ ok: true }, 5)).toBeUndefined();
    expect(failureMessage({ ok: false, failedAttempts: 1, lockedForMs: 0 }, 5)).toEqual({
      key: 'lock.error.wrongLeft',
      count: 4,
      paused: false,
    });
    expect(failureMessage({ ok: false, failedAttempts: 5, lockedForMs: 30_000 }, 5)).toEqual({
      key: 'lock.error.wait',
      paused: true,
    });
  });
});

describe('messages', () => {
  it('every key is prefixed lock. and has text', () => {
    for (const [k, v] of Object.entries(lockFr)) {
      expect(k.startsWith('lock.')).toBe(true);
      expect(v.length).toBeGreaterThan(0);
    }
  });
  it('the explanation says what the lock does not do', () => {
    expect(lockFr['lock.explain']).toContain('ne chiffre pas');
  });
});

/** A minimal document: visibility and listeners. */
function fakeDoc() {
  const listeners = new Set<() => void>();
  const doc = {
    visibilityState: 'visible' as 'visible' | 'hidden',
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
    set(state: 'visible' | 'hidden') {
      doc.visibilityState = state;
      listeners.forEach((l) => l());
    },
    count: () => listeners.size,
  };
  return doc;
}

describe('autoLock', () => {
  function run(lockOn = true) {
    const doc = fakeDoc();
    let time = 0;
    let relocks = 0;
    const app = {
      settings: { lock: lockOn ? ({} as never) : undefined },
      relock: () => relocks++,
    } as never;
    const stop = autoLock(app, doc as unknown as Document, () => time);
    return { doc, stop, relocks: () => relocks, advance: (ms: number) => (time += ms) };
  }

  it('locks when the app returns after more than 30 s', () => {
    const t = run();
    t.doc.set('hidden');
    t.advance(RELOCK_AFTER_MS + 1);
    t.doc.set('visible');
    expect(t.relocks()).toBe(1);
  });
  it('does not lock after exactly 30 s or less', () => {
    const t = run();
    t.doc.set('hidden');
    t.advance(RELOCK_AFTER_MS);
    t.doc.set('visible');
    expect(t.relocks()).toBe(0);
  });
  it('does not lock when there is no lock', () => {
    const t = run(false);
    t.doc.set('hidden');
    t.advance(10 * RELOCK_AFTER_MS);
    t.doc.set('visible');
    expect(t.relocks()).toBe(0);
  });
  it('a second "hidden" does not restart the clock; the cleanup removes the listener', () => {
    const t = run();
    t.doc.set('hidden');
    t.advance(20_000);
    t.doc.set('hidden');
    t.advance(20_000);
    t.doc.set('visible');
    expect(t.relocks()).toBe(1);
    t.stop();
    expect(t.doc.count()).toBe(0);
  });
});

describe('onboarding draft keeps a hash, never a clear PIN', () => {
  const setup = {
    pin: { salt: 'c2FsdA==', hash: 'aGFzaA==', iterations: 210000 },
    credentialId: 'cred',
  };
  it('reads a stored lockSetup back, field by field', () => {
    const s = sanitizeState({ ...initialState('fr-FR'), lockSetup: { ...setup, extra: '1234' } });
    expect(s.lockSetup).toEqual(setup);
    expect(JSON.stringify(s)).not.toContain('1234');
  });
  it('drops a damaged lockSetup', () => {
    expect(sanitizeState({ lockSetup: { pin: { salt: 1 } } }).lockSetup).toBeUndefined();
    expect(sanitizeState({ lockSetup: 'x' }).lockSetup).toBeUndefined();
  });
  it('skipping the step discards it', () => {
    const s = skipStep({ ...initialState('fr-FR'), lockSetup: setup }, 'lock', '2026-11-28');
    expect(s.lock).toBe('none');
    expect(s.lockSetup).toBeUndefined();
  });
});
