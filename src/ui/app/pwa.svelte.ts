import {
  detectPlatform,
  installHint,
  isStandalone,
  listenForInstallPrompt,
  triggerInstall,
  type InstallHint,
  type InstallPromptEvent,
  type Platform,
} from './install';
import { activateWaitingWorker, subscribeToUpdates, type WorkerLike } from './offline';
import {
  readOutcome,
  requestPersistence,
  shouldWarnAboutPersistence,
  writeOutcome,
  type PersistOutcome,
} from './persistence';

/** Reactive state of the installable-app features: install offer, installed or not, storage persistence, new version. */
class PwaState {
  standalone = $state(false);
  platform = $state<Platform>('desktop');
  offer = $state<InstallPromptEvent | undefined>(undefined);
  persistence = $state<PersistOutcome | undefined>(undefined);
  waitingWorker = $state<WorkerLike | undefined>(undefined);

  get hint(): InstallHint {
    return installHint({
      standalone: this.standalone,
      platform: this.platform,
      canPrompt: this.offer !== undefined,
    });
  }

  get warnAboutPersistence(): boolean {
    return shouldWarnAboutPersistence({ outcome: this.persistence, standalone: this.standalone });
  }

  /** Shows the browser's install dialog (the offer is single use). */
  async install(): Promise<void> {
    const offer = this.offer;
    if (!offer) return;
    this.offer = undefined;
    await triggerInstall(offer);
  }

  /** Asks the browser to keep the data safe, once: later runs only re-read the answer. */
  async ensurePersistence(): Promise<void> {
    if (this.persistence !== undefined) return;
    const outcome = await requestPersistence(
      typeof navigator === 'undefined' ? undefined : navigator.storage,
    );
    this.persistence = outcome;
    writeOutcome(safeLocalStorage(), outcome);
  }

  /** Lets the waiting worker take over: the page reloads when it does. */
  reload(): void {
    if (this.waitingWorker) activateWaitingWorker(this.waitingWorker);
  }
}

function safeLocalStorage(): Storage | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}

export const pwa = new PwaState();

let started = false;

/** Starts listening (install offer, display mode, new versions). Called once, at start-up. */
export function startPwa(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  pwa.platform = detectPlatform(navigator);
  const media = window.matchMedia?.('(display-mode: standalone)');
  const refresh = () => {
    pwa.standalone = isStandalone({
      displayModeStandalone: media?.matches ?? false,
      navigatorStandalone: (navigator as { standalone?: boolean }).standalone,
    });
  };
  refresh();
  media?.addEventListener?.('change', refresh);
  listenForInstallPrompt(
    window,
    (event) => (pwa.offer = event),
    () => {
      pwa.offer = undefined;
      refresh();
    },
  );
  pwa.persistence = readOutcome(safeLocalStorage());
  // The browser may have granted persistence since (Chromium does once the app is installed): re-read the answer.
  if (pwa.persistence === 'denied') {
    void navigator.storage?.persisted?.().then((granted) => {
      if (granted) {
        pwa.persistence = 'granted';
        writeOutcome(safeLocalStorage(), 'granted');
      }
    });
  }
  subscribeToUpdates((worker) => (pwa.waitingWorker = worker));
}
