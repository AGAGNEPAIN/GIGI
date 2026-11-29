/** Minimal i18n: flat message catalogues per locale, French as the reference and fallback. */
export type Params = Record<string, string | number>;
type Catalogue = Record<string, string>;

const catalogues: Record<string, Catalogue> = {};
let locale = $state('fr');

/** Adds messages to a locale (called once per screen group at start-up). Keys are namespaced: "onboarding.welcome1.title". */
export function registerMessages(lang: string, messages: Catalogue): void {
  catalogues[lang] = { ...catalogues[lang], ...messages };
}

export function setLocale(lang: string): void {
  locale = lang;
}
export function getLocale(): string {
  return locale;
}

/**
 * Pseudo-locale "xx": every French message made 30 % longer, to check that screens survive English-length text.
 * Placeholders such as {name} are kept intact.
 */
export function expandMessage(text: string): string {
  const extra = Math.ceil(text.replace(/\{[^}]+\}/g, '').length * 0.3);
  return `${text}${'·'.repeat(extra)}`;
}

function interpolate(text: string, params?: Params): string {
  return params
    ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m))
    : text;
}

function lookup(key: string): string | undefined {
  if (locale === 'xx') {
    const fr = catalogues.fr?.[key];
    return fr === undefined ? undefined : expandMessage(fr);
  }
  return catalogues[locale]?.[key] ?? catalogues.fr?.[key];
}

/** Translates a key. A missing key shows itself in brackets so it is noticed (and fails tests that look for real text). */
export function t(key: string, params?: Params): string {
  const text = lookup(key);
  return text === undefined ? `⟦${key}⟧` : interpolate(text, params);
}

/** Picks "key.one" or "key.other" by count (French: 0 and 1 are singular). */
export function tp(key: string, count: number, params?: Params): string {
  const singular = locale === 'fr' ? count === 0 || count === 1 : count === 1;
  return t(`${key}.${singular ? 'one' : 'other'}`, { count, ...params });
}

/** Keys registered for French (used by tests to check that every key a screen uses exists). */
export function frenchKeys(): string[] {
  return Object.keys(catalogues.fr ?? {});
}
