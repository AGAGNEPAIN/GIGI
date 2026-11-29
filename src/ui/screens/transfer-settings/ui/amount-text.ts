import type { Currency } from '../../../../engine';

/** Text of an amount field for minor units: whole amounts drop the decimals ("2400"), others use a comma ("12,5"). */
export function amountToText(units: number, exponent: number): string {
  const factor = 10 ** exponent;
  const sign = units < 0 ? '-' : '';
  const abs = Math.abs(units);
  const whole = Math.floor(abs / factor);
  const fraction = abs % factor;
  if (fraction === 0) return units === 0 ? '0' : `${sign}${whole}`;
  const digits = String(fraction).padStart(exponent, '0').replace(/0+$/, '');
  return `${sign}${whole},${digits}`;
}

/** "€" for the euro, otherwise the currency code. */
export function currencySymbol(currency: Currency): string {
  return currency.code === 'EUR' ? '€' : currency.code;
}
