import { describe, expect, it } from 'vitest';
import {
  detectPlatform,
  installHint,
  isStandalone,
  listenForInstallPrompt,
  triggerInstall,
  type InstallPromptEvent,
} from '../../../src/ui/app/install';
import {
  PERSISTENCE_KEY,
  parseOutcome,
  readOutcome,
  requestPersistence,
  shouldWarnAboutPersistence,
  writeOutcome,
} from '../../../src/ui/app/persistence';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';

describe('platform detection', () => {
  it('recognises iPhone, Android and desktop', () => {
    expect(detectPlatform({ userAgent: IPHONE })).toBe('ios');
    expect(detectPlatform({ userAgent: ANDROID })).toBe('android');
    expect(detectPlatform({ userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 0 })).toBe(
      'desktop',
    );
  });
  it('recognises an iPad that announces itself as a Mac by its touch screen', () => {
    expect(detectPlatform({ userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 5 })).toBe('ios');
  });
});

describe('installed detection', () => {
  it('is installed in display-mode standalone or with the iOS flag', () => {
    expect(isStandalone({ displayModeStandalone: true })).toBe(true);
    expect(isStandalone({ displayModeStandalone: false, navigatorStandalone: true })).toBe(true);
    expect(isStandalone({ displayModeStandalone: false, navigatorStandalone: false })).toBe(false);
    expect(isStandalone({ displayModeStandalone: false })).toBe(false);
  });
});

describe('install hint', () => {
  const hint = (platform: 'ios' | 'android' | 'desktop', canPrompt: boolean, standalone = false) =>
    installHint({ platform, canPrompt, standalone });
  it('shows nothing once installed, whatever the platform', () => {
    expect(hint('ios', false, true)).toBe('none');
    expect(hint('android', true, true)).toBe('none');
  });
  it('uses the captured install offer first', () => {
    expect(hint('android', true)).toBe('prompt');
    expect(hint('desktop', true)).toBe('prompt');
  });
  it('explains the share sheet on iOS, which has no offer', () => {
    expect(hint('ios', false)).toBe('ios');
  });
  it('gives a generic hint on an Android browser without an offer, and nothing on a desktop', () => {
    expect(hint('android', false)).toBe('generic');
    expect(hint('desktop', false)).toBe('none');
  });
});

describe('install offer', () => {
  function fakeTarget() {
    const handlers = new Map<string, (e: Event) => void>();
    return {
      handlers,
      addEventListener: (type: string, fn: (e: Event) => void) => void handlers.set(type, fn),
      removeEventListener: (type: string) => void handlers.delete(type),
    };
  }
  const fakeOffer = (outcome: 'accepted' | 'dismissed', fails = false) => {
    const calls = { prevented: 0, prompted: 0 };
    const event = {
      preventDefault: () => void calls.prevented++,
      prompt: async () => {
        calls.prompted++;
        if (fails) throw new Error('already used');
      },
      userChoice: Promise.resolve({ outcome }),
    } as unknown as InstallPromptEvent;
    return { event, calls };
  };

  it('captures the offer, cancels the browser mini-infobar, and reports the installation', () => {
    const target = fakeTarget();
    const offers: unknown[] = [];
    let installed = 0;
    const stop = listenForInstallPrompt(
      target,
      (e) => offers.push(e),
      () => installed++,
    );
    const { event, calls } = fakeOffer('accepted');
    target.handlers.get('beforeinstallprompt')!(event as unknown as Event);
    expect(calls.prevented).toBe(1);
    expect(offers).toEqual([event]);
    target.handlers.get('appinstalled')!(new Event('appinstalled'));
    expect(installed).toBe(1);
    stop();
    expect(target.handlers.size).toBe(0);
  });

  it('triggers the install dialog and returns the choice', async () => {
    const accepted = fakeOffer('accepted');
    expect(await triggerInstall(accepted.event)).toBe('accepted');
    expect(accepted.calls.prompted).toBe(1);
    expect(await triggerInstall(fakeOffer('dismissed').event)).toBe('dismissed');
  });

  it('treats a failing prompt as dismissed instead of throwing', async () => {
    expect(await triggerInstall(fakeOffer('accepted', true).event)).toBe('dismissed');
  });
});

describe('storage persistence', () => {
  it('is unsupported without the API', async () => {
    expect(await requestPersistence(undefined)).toBe('unsupported');
    expect(await requestPersistence({})).toBe('unsupported');
  });
  it('is granted without asking when the browser already persists', async () => {
    let asked = 0;
    const outcome = await requestPersistence({
      persisted: async () => true,
      persist: async () => {
        asked++;
        return false;
      },
    });
    expect(outcome).toBe('granted');
    expect(asked).toBe(0);
  });
  it('reports the browser answer, and a failure as denied', async () => {
    expect(await requestPersistence({ persist: async () => true })).toBe('granted');
    expect(await requestPersistence({ persist: async () => false })).toBe('denied');
    expect(
      await requestPersistence({
        persist: async () => {
          throw new Error('nope');
        },
      }),
    ).toBe('denied');
  });

  it('stores and reads the outcome, ignoring junk and unusable storage', () => {
    const values = new Map<string, string>();
    const store = {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => void values.set(k, v),
    };
    expect(readOutcome(store)).toBeUndefined();
    writeOutcome(store, 'denied');
    expect(values.get(PERSISTENCE_KEY)).toBe('denied');
    expect(readOutcome(store)).toBe('denied');
    values.set(PERSISTENCE_KEY, 'maybe');
    expect(readOutcome(store)).toBeUndefined();
    expect(parseOutcome(null)).toBeUndefined();
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readOutcome(broken)).toBeUndefined();
    expect(() => writeOutcome(broken, 'granted')).not.toThrow();
    expect(readOutcome(undefined)).toBeUndefined();
  });

  it('warns only when refused (or unable to ask) and not installed', () => {
    const warn = (
      outcome: Parameters<typeof shouldWarnAboutPersistence>[0]['outcome'],
      standalone = false,
    ) => shouldWarnAboutPersistence({ outcome, standalone });
    expect(warn(undefined)).toBe(false);
    expect(warn('granted')).toBe(false);
    expect(warn('denied')).toBe(true);
    expect(warn('unsupported')).toBe(true);
    expect(warn('denied', true)).toBe(false);
  });
});
