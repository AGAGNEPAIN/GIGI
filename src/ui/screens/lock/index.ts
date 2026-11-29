import type { RouteDef } from '../../app/routes';
import { registerMessages } from '../../i18n/index.svelte';
import OnboardingPin from './OnboardingPin.svelte';
import SettingsLock from './SettingsLock.svelte';
import { lockFr } from './messages';
import './seeds';

registerMessages('fr', lockFr);

/**
 * Routes of the lock screens. None of them is in the mockups, so none is in the flow map. The lock screen itself
 * is not a route: the Shell shows `LockGate` over every route while the app is locked.
 */
export const lockRoutes: RouteDef[] = [
  { path: '/onboarding/lock/pin', screen: 'LockPinSetup', component: OnboardingPin },
  { path: '/settings/lock/:mode', screen: 'SettingsLock', component: SettingsLock },
];
