import { Money, type Currency } from '../engine';

const MINUS = '−';
const NBSP = ' ';

/**
 * Formats minor units for display: "2 460 €", "− 280 €". The minus sign is a real character (never colour alone)
 * and whole amounts drop their decimals unless `decimals` is set.
 */
export function formatAmount(
  units: number,
  currency: Currency,
  locale = 'fr-FR',
  opts: { decimals?: boolean; signed?: boolean } = {},
): string {
  const text = Money.fromMinorUnits(Math.abs(units), currency).format(locale, {
    trimZeros: !opts.decimals,
  });
  if (units < 0) return `${MINUS}${NBSP}${text}`;
  return opts.signed && units > 0 ? `+${NBSP}${text}` : text;
}

/** Spoken form of an amount for screen readers: "moins 280 €" is clearer than a bare minus sign. */
export function amountForScreenReader(
  units: number,
  currency: Currency,
  negativeWord: string,
  locale = 'fr-FR',
): string {
  const text = Money.fromMinorUnits(Math.abs(units), currency).format(locale, { trimZeros: true });
  return units < 0 ? `${negativeWord} ${text}` : text;
}
