import { describe, expect, it, vi } from 'vitest';
import { setApp, type App } from '../../../../src/ui/app/app.svelte';
import type { Draft } from '../../../../src/storage/repository';
import type { BudgetData } from '../../../../src/engine';
import { registerMessages } from '../../../../src/ui/i18n/index.svelte';
import { onboardingFr } from '../../../../src/ui/screens/onboarding/messages';
import {
  getSession,
  OnboardingSession,
} from '../../../../src/ui/screens/onboarding/session.svelte';
import { sampleAnswers } from '../../../../src/ui/screens/onboarding/seeds';

registerMessages('fr', onboardingFr);
vi.stubGlobal('location', { hash: '' });

class FakeApp {
  draft?: Draft;
  data?: BudgetData;
  settings: Record<string, unknown> = { language: 'fr', lockEnabled: false };
  today = '2026-11-28';
  lockOn = false;
  erasures = 0;
  lock = {
    enable: vi.fn(async () => {
      this.lockOn = true;
    }),
    disable: vi.fn(async () => {
      this.lockOn = false;
    }),
    isEnabled: vi.fn(async () => this.lockOn),
  };
  unlock = vi.fn();
  device = { lock: this.lock };
  async saveDraft(d: Draft) {
    this.draft = d;
  }
  async clearDraft() {
    this.draft = undefined;
  }
  async setData(d: BudgetData) {
    this.data = d;
  }
  async updateSettings(p: Record<string, unknown>) {
    this.settings = { ...this.settings, ...p };
  }
}
const make = () => {
  const app = new FakeApp();
  return { app, session: new OnboardingSession(app as unknown as App) };
};
const importDraft = (): Draft => ({
  step: 'import',
  state: {
    items: [
      {
        id: 'imported-1',
        label: 'Gym',
        category: 'imported',
        type: 'recurring',
        periodicity: 'monthly',
        start: '2026-11-01',
        versions: [{ effectiveFrom: '2026-11-01', amount: 3000 }],
      },
    ],
    needsDay: ['imported-1'],
  },
});

describe('onboarding session', () => {
  it('re-reads a draft written outside the session (import screens)', () => {
    const { app, session } = make();
    expect(session.state.charges).toEqual([]);
    app.draft = importDraft();
    session.sync();
    expect(session.state.charges.map((c) => c.id)).toEqual(['imported-1']);
    expect(session.state.charges[0]!.needsDay).toBe(true);
    expect(session.step).toBe('fixed-charges');
  });
  it('merges an import into the answers already typed in the session', () => {
    const { app, session } = make();
    session.change((s) => ({ ...s, balance: 4200 }));
    app.draft = importDraft();
    session.sync();
    expect(session.state.balance).toBe(4200);
    expect(session.state.charges).toHaveLength(1);
  });
  it('saves the draft again in the onboarding shape, and does not loop', async () => {
    const { app, session } = make();
    app.draft = importDraft();
    session.sync();
    await Promise.resolve();
    expect(app.draft!.step).toBe('fixed-charges');
    const saved = app.draft;
    session.sync();
    expect(app.draft).toBe(saved);
  });
  it('reads an import draft present at creation', () => {
    const app = new FakeApp();
    app.draft = importDraft();
    const session = new OnboardingSession(app as unknown as App);
    expect(session.state.charges).toHaveLength(1);
    expect(session.step).toBe('fixed-charges');
  });
  it('forgets the answers kept in memory once the device was erased', () => {
    const app = new FakeApp();
    setApp(app as unknown as App);
    getSession().state = { ...getSession().state, balance: 4200 };
    expect(getSession().state.balance).toBe(4200);
    app.erasures++;
    expect(getSession().state.balance).not.toBe(4200);
  });
  it('skip discards the answers of the step before moving on', async () => {
    const { session } = make();
    session.change((s) => ({
      ...s,
      sharing: { enabled: true, person: 'Alex', shares: [{ itemId: 'rent', otherRateBp: 5000 }] },
    }));
    await session.skip('sharing');
    expect(session.state.sharing).toMatchObject({ enabled: false, shares: [] });
  });
  const lockSetup = {
    pin: { salt: 'c2FsdA==', hash: 'aGFzaA==', iterations: 210000 },
    credentialId: 'cred-1',
  };
  it('sets the lock (with the hashed code) and the reminder only at the end', async () => {
    const { app, session } = make();
    session.state = {
      ...sampleAnswers(),
      lock: 'biometric',
      lockSetup,
      reminder: { enabled: true, day: 4, custom: true },
    };
    expect(app.lock.enable).not.toHaveBeenCalled();
    await session.finish();
    expect(session.failed).toBe(false);
    expect(app.lock.enable).toHaveBeenCalledTimes(1);
    expect(app.lock.enable).toHaveBeenCalledWith(lockSetup);
    // This session just created the code: it is open.
    expect(app.unlock).toHaveBeenCalled();
    expect(app.settings).toMatchObject({ lockEnabled: true, reminderDay: 4 });
  });
  it('the reminder follows the main income day unless the user picked one', async () => {
    const { app, session } = make();
    session.state = { ...sampleAnswers(), reminder: { enabled: true, day: 1 } };
    await session.finish();
    expect(app.settings.reminderDay).toBe(session.state.incomes[0]!.day);
  });
  it('a code-only choice drops the biometric credential', async () => {
    const { app, session } = make();
    session.state = { ...sampleAnswers(), lock: 'pin', lockSetup };
    await session.finish();
    expect(app.lock.enable).toHaveBeenCalledWith({ pin: lockSetup.pin, credentialId: undefined });
  });
  it('a lock chosen without a collected code is not switched on', async () => {
    const { app, session } = make();
    session.state = { ...sampleAnswers(), lock: 'pin' };
    await session.finish();
    expect(app.lock.enable).not.toHaveBeenCalled();
    expect(app.settings).toMatchObject({ lockEnabled: false });
  });
  it('"no lock" switches it off', async () => {
    const { app, session } = make();
    session.state = { ...sampleAnswers(), lock: 'none' };
    await session.finish();
    expect(app.lock.disable).toHaveBeenCalledTimes(1);
    expect(app.lock.enable).not.toHaveBeenCalled();
  });
  it('stores no reminder day when the reminder is off', async () => {
    const { app, session } = make();
    session.state = {
      ...sampleAnswers(),
      reminder: { enabled: false, day: 4 },
    };
    await session.finish();
    expect(app.settings.reminderDay).toBeUndefined();
  });
  it('persists the number format with the language at the end', async () => {
    const { app, session } = make();
    session.state = { ...sampleAnswers(), language: 'en', numberFormat: 'de-DE' };
    await session.finish();
    expect(app.settings).toMatchObject({ language: 'en', numberFormat: 'de-DE' });
  });
  it('starts again from the stored number format', async () => {
    const { app, session } = make();
    session.state = { ...sampleAnswers(), numberFormat: 'en-US' };
    await session.finish();
    const again = new OnboardingSession(app as unknown as App);
    expect(again.state.numberFormat).toBe('en-US');
  });
  it('turns the lock off for "none"', async () => {
    const { app, session } = make();
    session.state = { ...sampleAnswers(), lock: 'none' };
    await session.finish();
    expect(app.lock.disable).toHaveBeenCalledTimes(1);
    expect(app.settings.lockEnabled).toBe(false);
  });
});
