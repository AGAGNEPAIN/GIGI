import { getLocale, t } from '../../i18n/index.svelte';
import type { EntryPeriodicity } from './onboarding-state';

/** The Intl locale that follows the active language ("fr" -> "fr-FR"); the pseudo-locale reads as French. */
export function uiLocale(): string {
  return getLocale() === 'en' ? 'en-US' : 'fr-FR';
}

/** "1er" for the first of the month, the number otherwise ("le 5", "le 1er"). */
export const dayLabel = (day: number): string =>
  day === 1 ? t('onboarding.day.first') : String(day);

/** "800 € · le 5", with the periodicity when it is not monthly: "1 200 € · le 15 · annuel". */
export function detailText(amount: string, day: number, periodicity: EntryPeriodicity): string {
  const base = t('onboarding.detail.day', { amount, day: dayLabel(day) });
  return periodicity === 'monthly' ? base : `${base} · ${t(`onboarding.detail.${periodicity}`)}`;
}

/** "de loyer", "d’électricité": the label after "of", lower-cased, with the elision before a vowel. */
export function ofLabel(label: string): string {
  const lower = label.toLowerCase();
  const elided = /^[aeiouyàâäéèêëîïôöùûüh]/.test(lower);
  return t(elided ? 'onboarding.of.elided' : 'onboarding.of.plain', { label: lower });
}
