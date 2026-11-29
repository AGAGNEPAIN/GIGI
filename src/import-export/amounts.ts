/**
 * Parses a money amount typed or exported in a spreadsheet into minor units, using only integer arithmetic
 * on the digits. Returns undefined when the text is not an amount.
 *
 * Accepted: digits with optional grouping, one decimal separator, a sign (leading "-", "+", trailing "-", or
 * accounting parentheses), and a currency symbol or ISO code at either end. Anything else is rejected.
 *
 * Separators: when both "," and "." appear, the last one is the decimal separator. A single separator is
 * decimal if it appears once and is followed by at most `exponent` digits, or if the whole part is "0";
 * otherwise it groups thousands (exactly 3 digits per group) or the text is rejected.
 */
const CURRENCY = /^(?:[€$£¥]|eur|usd|gbp|chf|cad|jpy)+|(?:[€$£¥]|eur|usd|gbp|chf|cad|jpy)+$/gi;

export function parseAmount(input: unknown, exponent = 2): number | undefined {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return undefined;
    // Spreadsheet cells are already floats: round once, at the boundary.
    const units = Math.round(Number(input.toFixed(exponent)) * 10 ** exponent);
    return Number.isSafeInteger(units) ? units : undefined;
  }
  if (typeof input !== 'string') return undefined;
  let s = input.replace(/[\s\u00a0\u202f']/g, '');
  let negative = false;
  // Strip currency at the ends, around the parentheses too: "(12,50) €", "$(12.50)".
  s = s.replace(CURRENCY, '');
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1).replace(CURRENCY, '');
  }
  if (/^[-\u2212]/.test(s)) {
    negative = true;
    s = s.slice(1);
  } else if (/[-\u2212]$/.test(s)) {
    negative = true;
    s = s.slice(0, -1);
  }
  s = s.replace(/^\+/, '').replace(CURRENCY, ''); // "-€0.01": the symbol may follow the sign
  if (!/^\d[\d.,]*$/.test(s)) return undefined;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  let decimalAt = -1;
  if (lastComma >= 0 && lastDot >= 0) decimalAt = Math.max(lastComma, lastDot);
  else {
    const sep = lastComma >= 0 ? ',' : lastDot >= 0 ? '.' : '';
    if (sep) {
      const parts = s.split(sep);
      const digitsAfter = s.length - s.lastIndexOf(sep) - 1;
      if (parts.length === 2 && (digitsAfter <= exponent || parts[0] === '0'))
        decimalAt = s.lastIndexOf(sep);
      else if (!parts.slice(1).every((p) => p.length === 3) || parts[0]!.length > 3)
        return undefined; // e.g. "1.2.3", "12,3456"
    }
  }
  const whole = (decimalAt >= 0 ? s.slice(0, decimalAt) : s).replace(/[.,]/g, '');
  const fraction = decimalAt >= 0 ? s.slice(decimalAt + 1) : '';
  if (/[.,]/.test(fraction) || fraction.length > exponent) return undefined;
  const units = Number(`${whole || '0'}${fraction.padEnd(exponent, '0')}`);
  if (!Number.isSafeInteger(units)) return undefined;
  return negative ? -units : units;
}
