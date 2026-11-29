/**
 * Parses a money amount typed or exported in a spreadsheet into minor units, using only integer arithmetic
 * on the digits. Returns undefined when the text is not an amount.
 *
 * Separators: when both "," and "." appear, the last one is the decimal separator. A single separator
 * is decimal if followed by at most `exponent` digits (and appears once), otherwise it groups thousands.
 */
export function parseAmount(
  input: string | number | undefined | null,
  exponent = 2,
): number | undefined {
  if (input === undefined || input === null) return undefined;
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return undefined;
    // Spreadsheet cells are already floats: round once, at the boundary.
    const units = Math.round(Number(input.toFixed(exponent)) * 10 ** exponent);
    return Number.isSafeInteger(units) ? units : undefined;
  }
  let s = input.replace(/[\s\u00a0\u202f']/g, '');
  if (s === '') return undefined;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/[^\d.,+\-−]/g, '');
  if (/^[-−]/.test(s)) {
    negative = true;
    s = s.slice(1);
  } else if (/[-−]$/.test(s)) {
    negative = true;
    s = s.slice(0, -1);
  }
  s = s.replace(/^\+/, '');
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return undefined;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  let decimalAt = -1;
  if (lastComma >= 0 && lastDot >= 0) decimalAt = Math.max(lastComma, lastDot);
  else {
    const sep = lastComma >= 0 ? ',' : lastDot >= 0 ? '.' : '';
    if (sep) {
      const count = s.split(sep).length - 1;
      const digitsAfter = s.length - s.lastIndexOf(sep) - 1;
      if (count === 1 && digitsAfter <= exponent) decimalAt = s.lastIndexOf(sep);
      else if (count > 1 || digitsAfter !== 3) return undefined; // e.g. "1.2.3" or "12,3456"
    }
  }
  const whole = (decimalAt >= 0 ? s.slice(0, decimalAt) : s).replace(/[.,]/g, '');
  const fraction = decimalAt >= 0 ? s.slice(decimalAt + 1) : '';
  if (/[.,]/.test(fraction) || fraction.length > exponent) return undefined;
  const units = Number(`${whole || '0'}${fraction.padEnd(exponent, '0')}`);
  if (!Number.isSafeInteger(units)) return undefined;
  return negative ? -units : units;
}
