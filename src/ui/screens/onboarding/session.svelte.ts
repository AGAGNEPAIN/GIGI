import { queueCelebration } from '../../feedback';
import { getApp, type App } from '../../app/app.svelte';
import { t } from '../../i18n/index.svelte';
import { router } from '../../app/router.svelte';
import { PATHS } from '../../app/paths';
import { FIXED_TEMPLATES, VARIABLE_TEMPLATES } from './templates';
import {
  buildBudget,
  initialState,
  nextStep,
  reminderDay,
  previousStep,
  isImportDraft,
  mergeImportedItems,
  sanitizeStep,
  skipStep,
  stateFromDraft,
  stateFromBudget,
  stepPath,
  type OnboardingState,
  type StepId,
} from './onboarding-state';

const deviceLocale = (): string =>
  typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'fr-FR';

/** The template whose (translated) label is this one, ignoring case: an existing "Internet" item is that row. */
function templateOf(label: string, kind: 'fixed' | 'variable'): string | undefined {
  const wanted = label.trim().toLowerCase();
  const list = kind === 'fixed' ? FIXED_TEMPLATES : VARIABLE_TEMPLATES;
  return list.find((x) => t(x.label).toLowerCase() === wanted)?.id;
}

/** "YYYY-MM-DDTHH:MM": the day is the app's "today"; only the time of day comes from the device clock. */
function stamp(today: string): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${today}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/**
 * The onboarding in progress: the answers (shared by every step screen), where the user is, and the autosave of the
 * draft. A draft is saved after every step and after every change, so the user can leave at any time and resume.
 */
export class OnboardingSession {
  state = $state<OnboardingState>(initialState());
  /** The step the user is on (set by each step screen when it opens). */
  step = $state<StepId>('balance');
  /** Set when the budget could not be saved at the end. */
  failed = $state(false);

  /** The draft the session last read or wrote: when `app.draft` is another one, it changed outside the session. */
  private seen: App['draft'] = undefined;

  constructor(readonly app: App) {
    this.load();
    this.seen = this.app.draft;
  }

  /**
   * Re-reads the draft when it was written elsewhere (the import screens save a draft of their own). An import
   * draft is merged into the answers in memory, then saved again in the onboarding shape.
   */
  sync(): void {
    const draft = this.app.draft;
    if (draft === this.seen) return;
    this.seen = draft;
    if (draft && isImportDraft(draft)) {
      this.state = mergeImportedItems($state.snapshot(this.state) as OnboardingState, draft.state);
      this.step = sanitizeStep(draft.step);
      void this.save(this.step);
    } else {
      this.load();
    }
  }

  /** Reads the draft, or the current budget (onboarding started again from the settings), or proposes fresh values. */
  private load(): void {
    const draft = this.app.draft;
    if (draft) {
      this.state = stateFromDraft(draft, deviceLocale());
      this.step = sanitizeStep(draft.step);
      if (isImportDraft(draft)) void this.save(this.step);
    } else if (this.app.data) {
      this.state = stateFromBudget(
        this.app.data,
        this.app.settings,
        deviceLocale(),
        templateOf,
        this.today,
      );
    } else {
      this.state = initialState(deviceLocale());
    }
  }

  get today(): string {
    return this.app.today;
  }

  /** Changes the answers and saves the draft. */
  change(fn: (s: OnboardingState) => OnboardingState): void {
    this.state = fn($state.snapshot(this.state) as OnboardingState);
    void this.save(this.step);
  }

  /** Called by a step screen when it opens. */
  enter(step: StepId): void {
    this.step = step;
  }

  async save(step: StepId): Promise<void> {
    if (step.startsWith('intro-')) return;
    const state = {
      ...($state.snapshot(this.state) as OnboardingState),
      savedAt: stamp(this.today),
    };
    await this.app.saveDraft({ step, state });
    this.seen = this.app.draft;
  }

  /** "Passer": discards the partial or invalid answers of the step, then goes on. */
  async skip(step: StepId): Promise<void> {
    this.state = skipStep($state.snapshot(this.state) as OnboardingState, step, this.today);
    await this.next(step);
  }

  /** Saves the draft at `step` and shows it. */
  async go(step: StepId): Promise<void> {
    this.step = step;
    await this.save(step);
    router.go(stepPath(step));
  }
  next(from: StepId): Promise<void> {
    const to = nextStep(from);
    return to ? this.go(to) : Promise.resolve();
  }
  back(from: StepId): Promise<void> {
    const to = previousStep(from);
    return to ? this.go(to) : Promise.resolve();
  }

  /** Forgets the draft and starts again from proposed values (or from the current budget when there is one). */
  async restart(): Promise<void> {
    await this.app.clearDraft();
    this.step = 'balance';
    this.load();
    this.seen = this.app.draft;
  }

  /** The end: saves the budget, forgets the draft and shows the home screen. */
  async finish(): Promise<void> {
    this.failed = false;
    try {
      const s = $state.snapshot(this.state) as OnboardingState;
      const data = buildBudget(s, this.today, this.app.data);
      await this.app.setData(data);
      // The phone's lock and reminder are set only now, once the budget exists.
      const lock = this.app.native.lock;
      if (s.lock === 'none') await lock.disable();
      else if (s.lockSetup) {
        // The user just chose the code: this session is open (before the lock exists, so no lock screen flashes).
        this.app.unlock();
        await lock.enable({
          pin: s.lockSetup.pin,
          credentialId: s.lock === 'biometric' ? s.lockSetup.credentialId : undefined,
        });
      }
      // Otherwise no code was collected (onboarding started again with a lock already set): the lock stays as it is.
      const reminderOn = s.reminder.enabled;
      // No-op on the web (the home screen shows the reminder); the native build schedules a real one.
      if (reminderOn)
        await this.app.native.notifications.scheduleMonthlyReminder(
          reminderDay(s),
          t('onboarding.reminder.message'),
        );
      await this.app.updateSettings({
        language: s.language,
        numberFormat: s.numberFormat,
        lockEnabled: await lock.isEnabled(),
        reminderDay: reminderOn ? reminderDay(s) : undefined,
      });
      await this.app.clearDraft();
      // A later "redo the configuration" must start from the data as they are then.
      sessions.delete(this.app);
      queueCelebration('welcome');
      router.go(PATHS.home);
    } catch {
      this.failed = true;
    }
  }
}

const sessions = new WeakMap<App, OnboardingSession>();
/** The onboarding session of the running app. */
export function getSession(): OnboardingSession {
  const app = getApp();
  let session = sessions.get(app);
  if (!session) {
    session = new OnboardingSession(app);
    sessions.set(app, session);
  } else {
    session.sync();
  }
  return session;
}
