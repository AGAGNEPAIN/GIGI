import { diffDays, type Day } from '../../../engine';
import { t, tp } from '../../i18n/index.svelte';

/** A balance or backup older than this many days is "stale" (the banners of the home screen). */
export const STALE_AFTER_DAYS = 30;

/** Whole days from `from` to `to` (never negative: a date in the future counts as today). */
export function daysSince(from: Day, to: Day): number {
  return Math.max(0, diffDays(from, to));
}

/** "aujourd’hui", "hier", "il y a 41 jours". */
export function agoText(days: number): string {
  if (days <= 0) return t('hcs.ago.today');
  if (days === 1) return t('hcs.ago.yesterday');
  return tp('hcs.ago', days);
}

/** "Dernier solde il y a 41 jours" is only shown when the balance is older than 30 days. */
export function staleDays(from: Day | undefined, today: Day): number | undefined {
  if (from === undefined) return undefined;
  const days = daysSince(from, today);
  return days > STALE_AFTER_DAYS ? days : undefined;
}

/** "28 novembre", "1er novembre": the date as a screen reader should say it. */
export function spokenDay(day: Day, locale = 'fr-FR'): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const text = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));
  return locale.startsWith('fr') && d === 1 ? text.replace(/^1 /, '1er ') : text;
}
