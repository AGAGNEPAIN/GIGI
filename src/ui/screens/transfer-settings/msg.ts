import { t, tp, type Params } from '../../i18n/index.svelte';

const PREFIX = 'transferSettings.';

/**
 * Translates a message of this screen group ("import.file.title" -> "transferSettings.import.file.title").
 * Keys starting with "common." are the shared messages ("common.back").
 */
export const m = (key: string, params?: Params): string =>
  t(key.startsWith('common.') ? key : PREFIX + key, params);
/** Plural form of a message of this screen group ("key.one" / "key.other"). */
export const mp = (key: string, count: number, params?: Params): string =>
  tp(PREFIX + key, count, params);

/** The `locale` used to format dates and amounts on these screens. */
export const LOCALE = 'fr-FR';
