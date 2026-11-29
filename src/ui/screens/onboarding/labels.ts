import { t } from '../../i18n/index.svelte';
import type { EntryPeriodicity } from './onboarding-state';

/** "1er" for the first of the month, the number otherwise ("le 5", "le 1er"). */
export const dayLabel = (day: number): string => (day === 1 ? '1er' : String(day));

/** "800 € · le 5", with the periodicity when it is not monthly: "1 200 € · le 15 · annuel". */
export function detailText(amount: string, day: number, periodicity: EntryPeriodicity): string {
  const base = t('onboarding.detail.day', { amount, day: dayLabel(day) });
  return periodicity === 'monthly' ? base : `${base} · ${t(`onboarding.detail.${periodicity}`)}`;
}

/** "de loyer", "d’électricité": the label after "of", lower-cased, with the elision before a vowel. */
export function ofLabel(label: string): string {
  const lower = label.toLowerCase();
  return /^[aeiouyàâäéèêëîïôöùûüh]/.test(lower) ? `d’${lower}` : `de ${lower}`;
}
