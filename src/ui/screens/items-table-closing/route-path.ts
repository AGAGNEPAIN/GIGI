import { router } from '../../app/router.svelte';

/** The third segment of the current path ("/items/rent" gives "rent", "/closing/2026-10/done" gives "2026-10"). */
export const secondSegment = (): string => decodeURIComponent(router.path.split('/')[2] ?? '');
