import type { Month } from '../../../engine';

/**
 * The month the table showed when something was opened from it. The forms go back to "/table" without a month:
 * the table then comes back where it was. Forgotten once used, and when the app is closed.
 */
let place: Month | undefined;

export function rememberPlace(month: Month | undefined): void {
  place = month;
}

export function takePlace(): Month | undefined {
  const month = place;
  place = undefined;
  return month;
}
