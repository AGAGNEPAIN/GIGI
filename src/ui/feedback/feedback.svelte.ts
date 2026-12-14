import { untrack } from 'svelte';
import { playSound, unlockAudio, type CueName } from './sound';

/**
 * Sound and haptic feedback. One device preference (sounds and vibrations go together): it lives in localStorage,
 * not in the budget, so a backup restored on another phone never turns the sound on there.
 */
const KEY = 'gigi.feedback';

function readEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

class Prefs {
  enabled = $state(readEnabled());
  set(on: boolean): void {
    this.enabled = on;
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch {
      // Private mode: the choice lasts until the page closes.
    }
  }
}

export const feedbackPrefs = new Prefs();

/** Vibration pattern (ms) per cue, on the phones that support it. Absent = no vibration. */
const HAPTICS: Partial<Record<CueName, number | number[]>> = {
  tap: 6,
  press: 10,
  key: 6,
  tab: 8,
  select: 6,
  switchOn: 12,
  switchOff: 8,
  saved: 10,
  coin: [12, 40, 18],
  success: [10, 30, 14],
  fanfare: [14, 40, 14, 40, 30],
  delete: 24,
  error: [30, 50, 30],
  verdictYes: [10, 30, 14],
  verdictTight: [14, 40, 14],
  verdictNo: [40, 40, 40],
  unlock: [10, 30, 14],
};

/** A quiet cue right after a louder one is dropped: a button press then its "saved" confirmation play as one gesture. */
const PRIORITY: Record<CueName, number> = {
  tap: 1,
  key: 1,
  scrub: 1,
  select: 1,
  back: 1,
  tab: 1,
  sheetOpen: 1,
  sheetClose: 1,
  press: 2,
  switchOn: 2,
  switchOff: 2,
  saved: 2,
  coin: 3,
  success: 3,
  delete: 3,
  error: 3,
  verdictYes: 3,
  verdictTight: 3,
  verdictNo: 3,
  unlock: 3,
  fanfare: 4,
};
const SHADOW_MS = 260;

let lastPriority = 0;
let lastAt = -Infinity;

/** In test builds every cue that would play is recorded here, so a test can assert on the feedback of an action. */
function record(name: CueName, n: number): void {
  if (import.meta.env.VITE_TEST_HOOKS !== '1') return;
  const w = window as unknown as { __cues?: string[] };
  (w.__cues ??= []).push(n ? `${name}:${n}` : name);
}

const automated = typeof navigator !== 'undefined' && navigator.webdriver === true;

/**
 * Plays a cue (sound + haptic). `n` picks the note of the cues that have a ladder (tab, key, scrub).
 * Never throws and never blocks: feedback must not be able to break an action.
 */
export function cue(name: CueName, n = 0): void {
  // Read untracked: a cue fired from an $effect must not make that effect depend on the preference.
  if (!untrack(() => feedbackPrefs.enabled)) return;
  const now = performance.now();
  const priority = PRIORITY[name];
  if (priority < lastPriority && now - lastAt < SHADOW_MS) return;
  lastPriority = priority;
  lastAt = now;
  record(name, n);
  if (automated) return;
  try {
    playSound(name, n);
    const pattern = HAPTICS[name];
    if (pattern !== undefined && typeof navigator.vibrate === 'function')
      navigator.vibrate(pattern);
  } catch {
    // Feedback is a bonus.
  }
}

export { unlockAudio };
