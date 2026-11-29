import { t, type Params } from '../../i18n/index.svelte';

/** Translates a key of this screen group ("table.title" is "itemsTableClosing.table.title"). */
export const mt = (key: string, params?: Params): string => t(`itemsTableClosing.${key}`, params);
