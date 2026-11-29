import { describe, expect, it } from 'vitest';
import { commonFr } from '../../../src/ui/i18n/common';
import {
  expandMessage,
  frenchKeys,
  getLocale,
  registerMessages,
  setLocale,
  t,
  tp,
} from '../../../src/ui/i18n/index.svelte';

registerMessages('fr', commonFr);
registerMessages('fr', {
  'test.hello': 'Bonjour {name}',
  'test.days.one': '{count} jour',
  'test.days.other': '{count} jours',
});
registerMessages('en', {
  'test.hello': 'Hello {name}',
  'test.days.one': '{count} day',
  'test.days.other': '{count} days',
});

describe('i18n', () => {
  it('translates with parameters and falls back to French', () => {
    setLocale('fr');
    expect(t('test.hello', { name: 'Alex' })).toBe('Bonjour Alex');
    setLocale('en');
    expect(t('test.hello', { name: 'Alex' })).toBe('Hello Alex');
    expect(t('common.back')).toBe('Retour'); // not translated in English yet: French fallback
    setLocale('fr');
  });
  it('shows a missing key in brackets so it is noticed', () => {
    expect(t('nope.nothing')).toBe('⟦nope.nothing⟧');
  });
  it('picks singular and plural by language rules (French: 0 and 1 are singular)', () => {
    setLocale('fr');
    expect(tp('test.days', 0)).toBe('0 jour');
    expect(tp('test.days', 1)).toBe('1 jour');
    expect(tp('test.days', 2)).toBe('2 jours');
    setLocale('en');
    expect(tp('test.days', 0)).toBe('0 days');
    expect(tp('test.days', 1)).toBe('1 day');
    setLocale('fr');
  });
  it('pseudo-locale makes every message 30 % longer and keeps placeholders', () => {
    setLocale('xx');
    expect(getLocale()).toBe('xx');
    const text = t('test.hello', { name: 'Alex' });
    expect(text.startsWith('Bonjour Alex')).toBe(true);
    expect(text.length).toBeGreaterThan('Bonjour Alex'.length);
    expect(expandMessage('abcdefghij').length).toBe(13);
    expect(expandMessage('{name}')).toBe('{name}');
    setLocale('fr');
  });
  it('exposes the French keys', () => {
    expect(frenchKeys()).toContain('nav.home');
  });
});
