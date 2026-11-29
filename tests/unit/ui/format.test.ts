import { describe, expect, it } from 'vitest';
import { EUR } from '../../../src/engine';
import { amountForScreenReader, formatAmount } from '../../../src/ui/format';

const norm = (s: string) => s.replace(new RegExp('[\\u00a0\\u202f]', 'g'), ' ');

describe('formatAmount', () => {
  it('drops decimals of whole amounts and groups thousands', () => {
    expect(norm(formatAmount(246000, EUR))).toBe('2 460 €');
    expect(norm(formatAmount(118450, EUR))).toBe('1 184,50 €');
    expect(norm(formatAmount(118450, EUR, 'fr-FR', { decimals: true }))).toBe('1 184,50 €');
    expect(norm(formatAmount(120000, EUR, 'fr-FR', { decimals: true }))).toBe('1 200,00 €');
  });
  it('groups 4-digit amounts with a no-break space, never the narrow one (the mockups use a plain-width space)', () => {
    expect(formatAmount(240000, EUR)).toBe('2\u00a0400\u00a0€');
    expect(formatAmount(120000, EUR)).toBe('1\u00a0200\u00a0€');
    expect(formatAmount(118450, EUR)).not.toContain('\u202f');
  });
  it('writes the minus as a real character, with a space, never colour alone', () => {
    expect(norm(formatAmount(-28000, EUR))).toBe('− 280 €');
    expect(formatAmount(-28000, EUR).startsWith('−')).toBe(true);
    expect(norm(formatAmount(-5, EUR))).toBe('− 0,05 €');
  });
  it('keeps the minus glued to the number with a no-break space', () => {
    expect(formatAmount(-28000, EUR).startsWith('\u2212\u00a0')).toBe(true);
    expect(formatAmount(-28000, EUR)).not.toMatch(/\u2212 /);
  });
  it('can show a plus sign for positive amounts, never for zero', () => {
    expect(norm(formatAmount(240000, EUR, 'fr-FR', { signed: true }))).toBe('+ 2 400 €');
    expect(norm(formatAmount(0, EUR, 'fr-FR', { signed: true }))).toBe('0 €');
  });
  it('supports other locales and zero-decimal currencies', () => {
    expect(formatAmount(123456, EUR, 'en-US', { decimals: true })).toBe('€1,234.56');
    expect(norm(formatAmount(1500, { code: 'JPY', exponent: 0 }, 'en-US'))).toBe('¥1,500');
  });
  it('speaks a negative amount in words', () => {
    expect(norm(amountForScreenReader(-28000, EUR, 'moins'))).toBe('moins 280 €');
    expect(norm(amountForScreenReader(28000, EUR, 'moins'))).toBe('280 €');
  });
});
