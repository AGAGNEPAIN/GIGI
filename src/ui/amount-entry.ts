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

const SPACES = /[\s\u00a0\u202f]/g;

/** The raw text of an amount field without the grouping spaces ("2 400,5" -> "2400,5"). */
export function stripGrouping(text: string): string {
  return text.replace(SPACES, '');
}

/**
 * Display form of the raw text of an amount field: thousands of the whole part are separated by a no-break space,
 * as in the mockups ("2400" -> "2 400"). Anything after the decimal comma and a lone sign are left as typed.
 */
export function groupDigits(raw: string): string {
  const negative = raw.startsWith('-');
  const body = negative ? raw.slice(1) : raw;
  const comma = body.indexOf(COMMA);
  const whole = comma === -1 ? body : body.slice(0, comma);
  const rest = comma === -1 ? '' : body.slice(comma);
  return `${negative ? '-' : ''}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}${rest}`;
}
