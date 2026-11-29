import { parseAmount } from '../import-export';

export type EntryKey =
  | { type: 'digit'; digit: string }
  | { type: 'minus' }
  | { type: 'decimal' }
  | { type: 'backspace' };

const COMMA = ',';

/**
 * Applies a keypad key to the text of an amount field. The text is raw ("-1184,50"): grouping is only for display.
 * Digits are limited, decimals are limited to the currency exponent, and a leading zero never stacks ("007").
 */
export function applyKey(text: string, key: EntryKey, exponent = 2, maxDigits = 12): string {
  const negative = text.startsWith('-');
  const body = negative ? text.slice(1) : text;
  const sign = negative ? '-' : '';
  switch (key.type) {
    case 'minus':
      return negative ? body : `-${body}`;
    case 'backspace': {
      const next = body.slice(0, -1);
      return next === '' ? '' : sign + next;
    }
    case 'decimal': {
      if (exponent === 0 || body.includes(COMMA)) return text;
      return `${sign}${body === '' ? '0' : body}${COMMA}`;
    }
    case 'digit': {
      if (!/^\d$/.test(key.digit)) return text;
      const [whole = '', fraction] = body.split(COMMA);
      if (fraction !== undefined)
        return fraction.length >= exponent ? text : `${sign}${body}${key.digit}`;
      if (whole.replace(/^0+/, '').length >= maxDigits) return text;
      return `${sign}${whole === '0' ? '' : whole}${key.digit}`;
    }
  }
}

/** Minor units of the typed text, or undefined while it is not an amount yet ("", "-", "12,"). */
export function entryToMinorUnits(text: string, exponent = 2): number | undefined {
  const trimmed = text.endsWith(COMMA) ? text.slice(0, -1) : text;
  if (trimmed === '' || trimmed === '-') return undefined;
  const units = parseAmount(trimmed, exponent);
  return units === undefined ? undefined : units + 0; // "-0" is zero, never negative zero
}
