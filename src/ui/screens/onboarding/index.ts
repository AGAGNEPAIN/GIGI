import type { RouteDef } from '../../app/routes';
import { registerMessages } from '../../i18n/index.svelte';
import Annual from './Annual.svelte';
import Balance from './Balance.svelte';
import FixedCharges from './FixedCharges.svelte';
import Income from './Income.svelte';
import Intro from './Intro.svelte';
import Language from './Language.svelte';
import Loans from './Loans.svelte';
import Lock from './Lock.svelte';
import MonthStart from './MonthStart.svelte';
import Provision from './Provision.svelte';
import Reminder from './Reminder.svelte';
import Review from './Review.svelte';
import Sharing from './Sharing.svelte';
import Start from './Start.svelte';
import Variable from './Variable.svelte';
import { onboardingFr } from './messages';
import './seeds';

registerMessages('fr', onboardingFr);

/**
 * Routes of the first-launch group. "/start" shows the welcome screen, or the resume screen when a draft exists
 * (both are the same route: clearing the draft turns one into the other).
 */
export const onboardingRoutes: RouteDef[] = [
  { path: '/start', screen: 'Welcome', component: Start },
  { path: '/onboarding/intro/1', screen: 'Intro1', component: Intro },
  { path: '/onboarding/intro/2', screen: 'Intro2', component: Intro },
  { path: '/onboarding/intro/3', screen: 'Intro3', component: Intro },
  { path: '/onboarding/language', screen: 'OnboardingLanguage', component: Language },
  { path: '/onboarding/lock', screen: 'OnboardingLock', component: Lock },
  { path: '/onboarding/balance', screen: 'OnboardingBalance', component: Balance },
  { path: '/onboarding/income', screen: 'OnboardingIncome', component: Income },
  { path: '/onboarding/month-start', screen: 'OnboardingMonthStart', component: MonthStart },
  { path: '/onboarding/fixed-charges', screen: 'OnboardingFixedCharges', component: FixedCharges },
  { path: '/onboarding/variable', screen: 'OnboardingVariable', component: Variable },
  { path: '/onboarding/loans', screen: 'OnboardingLoans', component: Loans },
  { path: '/onboarding/annual', screen: 'OnboardingAnnual', component: Annual },
  { path: '/onboarding/sharing', screen: 'OnboardingSharing', component: Sharing },
  { path: '/onboarding/provision', screen: 'OnboardingProvision', component: Provision },
  { path: '/onboarding/reminder', screen: 'OnboardingReminder', component: Reminder },
  { path: '/onboarding/review', screen: 'OnboardingReview', component: Review },
];
