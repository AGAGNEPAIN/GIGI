import type { RouteDef } from '../../app/routes';
import { registerMessages } from '../../i18n/index.svelte';
import { accountFr } from './messages';
import Privacy from './Privacy.svelte';
import SignIn from './SignIn.svelte';

registerMessages('fr', accountFr);

/** The way in, and what the app does with the data. None of them is in the mock-ups. */
export const accountRoutes: RouteDef[] = [
  { path: '/signin', screen: 'SignIn', component: SignIn },
  { path: '/privacy', screen: 'Privacy', component: Privacy },
];
