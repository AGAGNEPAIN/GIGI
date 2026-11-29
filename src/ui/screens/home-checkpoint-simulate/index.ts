import type { RouteDef } from '../../app/routes';
import { registerMessages } from '../../i18n/index.svelte';
import Checkpoint from './Checkpoint.svelte';
import CheckpointSaved from './CheckpointSaved.svelte';
import ConfirmBalance from './ConfirmBalance.svelte';
import Curve from './Curve.svelte';
import Home from './Home.svelte';
import { homeCheckpointSimulateFr } from './messages';
import RiskyMonth from './RiskyMonth.svelte';
import Simulate from './Simulate.svelte';
import SimulateSpread from './SimulateSpread.svelte';
import Today from './Today.svelte';
import './seeds';

registerMessages('fr', homeCheckpointSimulateFr);

/** Routes of this screen group: home, today, curve, risky month, checkpoint (3 screens), "Can I afford it?" (2). */
export const homeCheckpointSimulateRoutes: RouteDef[] = [
  { path: '/home', screen: 'Home', component: Home },
  { path: '/today', screen: 'Today', component: Today },
  { path: '/curve', screen: 'Curve', component: Curve },
  { path: '/risky-month/:month', screen: 'RiskyMonth', component: RiskyMonth },
  // The flow map points at a concrete month; routes.ts would otherwise put a placeholder on that exact path.
  { path: '/risky-month/2026-11', screen: 'RiskyMonth', component: RiskyMonth },
  { path: '/checkpoint', screen: 'Checkpoint', component: Checkpoint },
  { path: '/checkpoint/confirm', screen: 'ConfirmBalance', component: ConfirmBalance },
  { path: '/checkpoint/saved', screen: 'CheckpointSaved', component: CheckpointSaved },
  { path: '/simulate', screen: 'Simulate', component: Simulate },
  { path: '/simulate/spread', screen: 'SimulateSpread', component: SimulateSpread },
];
