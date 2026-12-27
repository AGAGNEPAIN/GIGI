/** Pure logic of the "install the app" help: which platform, already installed or not, and what to show. */

export type Platform = 'ios' | 'android' | 'desktop';

/** What the install row of the settings shows: nothing, a button (the browser offered an install), or an instruction. */
export type InstallHint = 'none' | 'prompt' | 'ios' | 'generic';

export interface NavigatorInfo {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
}

/** iPadOS 13+ announces itself as a Mac: it is told apart by its touch screen. */
export function detectPlatform(nav: NavigatorInfo): Platform {
  if (/iPhone|iPad|iPod/.test(nav.userAgent)) return 'ios';
  if (nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1) return 'ios';
  if (/Android/.test(nav.userAgent)) return 'android';
  return 'desktop';
}

/** Whether the app runs from the home screen (installed) rather than in a browser tab. */
export function isStandalone(env: {
  displayModeStandalone: boolean;
  navigatorStandalone?: boolean;
}): boolean {
  return env.displayModeStandalone || env.navigatorStandalone === true;
}

/**
 * The help to show. Nothing when the app is already installed. A captured install offer always wins (Chromium).
 * iOS Safari has no offer, only the share sheet. An Android browser without an offer gets a generic hint. A desktop
 * browser without an offer gets nothing: the app is meant for phones.
 */
export function installHint(input: {
  standalone: boolean;
  platform: Platform;
  canPrompt: boolean;
}): InstallHint {
  if (input.standalone) return 'none';
  if (input.canPrompt) return 'prompt';
  if (input.platform === 'ios') return 'ios';
  if (input.platform === 'android') return 'generic';
  return 'none';
}

/** The non-standard event Chromium fires when the app can be installed. */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Listens for the install offer. The browser's own mini-infobar is cancelled: the app shows its own invitation on the
 * main screens (`InstallInvite`) and keeps a button in the settings. `onInstalled` is called when the app gets installed (by this offer or by the browser menu).
 * Returns the function that stops listening.
 */
export function listenForInstallPrompt(
  target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
  onOffer: (event: InstallPromptEvent) => void,
  onInstalled: () => void,
): () => void {
  const offer = (e: Event) => {
    e.preventDefault();
    onOffer(e as InstallPromptEvent);
  };
  const installed = () => onInstalled();
  target.addEventListener('beforeinstallprompt', offer);
  target.addEventListener('appinstalled', installed);
  return () => {
    target.removeEventListener('beforeinstallprompt', offer);
    target.removeEventListener('appinstalled', installed);
  };
}

/** Shows the browser's install dialog. An offer can be used once: the caller forgets it afterwards. */
export async function triggerInstall(event: InstallPromptEvent): Promise<'accepted' | 'dismissed'> {
  try {
    await event.prompt();
    return (await event.userChoice).outcome;
  } catch {
    return 'dismissed';
  }
}
