import type { RouteDef } from '../../app/routes';
import { registerMessages } from '../../i18n/index.svelte';
import Checkpoint from './CheckpointRoute.svelte';
import CheckpointSaved from './CheckpointSavedRoute.svelte';
import ConfirmBalance from './ConfirmBalanceRoute.svelte';
import Curve from './CurveRoute.svelte';
import Home from './Home.svelte';
import { homeCheckpointSimulateFr } from './messages';
import PendingOperations from './PendingOperationsRoute.svelte';
import RiskyMonth from './RiskyMonth.svelte';
import Simulate from './SimulateRoute.svelte';
import SimulateSpread from './SimulateSpreadRoute.svelte';
import Today from './Today.svelte';
import './seeds';

registerMessages('fr', homeCheckpointSimulateFr);

/** Routes of this screen group: home, today, curve, risky month, checkpoint (4 screens), "Can I afford it?" (2). */
export const homeCheckpointSimulateRoutes: RouteDef[] = [
  { path: '/home', screen: 'Home', component: Home },
  { path: '/today', screen: 'Today', component: Today },
  { path: '/curve', screen: 'Curve', component: Curve },
  { path: '/risky-month/:month', screen: 'RiskyMonth', component: RiskyMonth },
  // The flow map points at a concrete month; routes.ts would otherwise put a placeholder on that exact path.
  { path: '/risky-month/2026-11', screen: 'RiskyMonth', component: RiskyMonth },
  { path: '/checkpoint', screen: 'Checkpoint', component: Checkpoint },
  { path: '/checkpoint/pending', screen: 'PendingOperations', component: PendingOperations },
  { path: '/checkpoint/confirm', screen: 'ConfirmBalance', component: ConfirmBalance },
  { path: '/checkpoint/saved', screen: 'CheckpointSaved', component: CheckpointSaved },
  { path: '/simulate', screen: 'Simulate', component: Simulate },
  { path: '/simulate/spread', screen: 'SimulateSpread', component: SimulateSpread },
];
