import { describe, expect, it, vi } from 'vitest';
import type { App } from '../../../../src/ui/app/app.svelte';
import type { Draft } from '../../../../src/storage/repository';
import type { BudgetData } from '../../../../src/engine';
import { registerMessages } from '../../../../src/ui/i18n/index.svelte';
import { onboardingFr } from '../../../../src/ui/screens/onboarding/messages';
import { OnboardingSession } from '../../../../src/ui/screens/onboarding/session.svelte';
import { sampleAnswers } from '../../../../src/ui/screens/onboarding/seeds';

registerMessages('fr', onboardingFr);
vi.stubGlobal('location', { hash: '' });

class FakeApp {
  draft?: Draft;
  data?: BudgetData;
  settings: Record<string, unknown> = { language: 'fr', lockEnabled: false };
  today = '2026-11-28';
  lock = { enable: vi.fn(async () => {}), disable: vi.fn(async () => {}) };
  notifications = {
    requestPermission: vi.fn(async () => 'granted'),
    scheduleMonthlyReminder: vi.fn(async () => {}),
  };
  native = { lock: this.lock, notifications: this.notifications };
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
  it('skip discards the answers of the step before moving on', async () => {
    const { session } = make();
    session.change((s) => ({ ...s, earlier: { amount: 5, date: '2026-11-27' } }));
    await session.skip('provision');
    expect(session.state.earlier).toBeNull();
  });
  it('sets the lock and the reminder only at the end', async () => {
    const { app, session } = make();
    session.state = {
      ...sampleAnswers(),
      lock: 'pin',
      reminder: { enabled: true, day: 4, permission: 'granted' },
    };
    expect(app.lock.enable).not.toHaveBeenCalled();
    await session.finish();
    expect(session.failed).toBe(false);
    expect(app.lock.enable).toHaveBeenCalledTimes(1);
    expect(app.notifications.scheduleMonthlyReminder).toHaveBeenCalledWith(4, expect.any(String));
    expect(app.settings).toMatchObject({ lockEnabled: true, reminderDay: 4 });
  });
  it('stores no reminder day when the permission was not granted', async () => {
    const { app, session } = make();
    session.state = {
      ...sampleAnswers(),
      reminder: { enabled: true, day: 4, permission: 'denied' },
    };
    await session.finish();
    expect(app.notifications.scheduleMonthlyReminder).not.toHaveBeenCalled();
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
