/** Pure logic of the invitation to install the app: how long a refusal is remembered. */

export const INVITE_KEY = 'gigi:install-invite-dismissed';
/** Someone who says no is not asked again for this long (the settings keep the button). */
export const INVITE_PAUSE_DAYS = 30;
const DAY_MS = 86_400_000;

/** Whether the invitation was refused recently. A storage that cannot be read counts as "never refused". */
export function inviteRefused(store: Pick<Storage, 'getItem'> | undefined, now: number): boolean {
  try {
    const at = Number(store?.getItem(INVITE_KEY) ?? NaN);
    return Number.isFinite(at) && now - at < INVITE_PAUSE_DAYS * DAY_MS;
  } catch {
    return false;
  }
}

export function refuseInvite(store: Pick<Storage, 'setItem'> | undefined, now: number): void {
  try {
    store?.setItem(INVITE_KEY, String(now));
  } catch {
    // asking again next time is harmless
  }
}
