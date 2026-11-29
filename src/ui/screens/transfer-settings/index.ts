import { FLOW_MAP } from '../../app/flow-map';
import type { RouteDef } from '../../app/routes';
import { registerMessages } from '../../i18n/index.svelte';
import EventForm from './events/EventForm.svelte';
import Events from './events/Events.svelte';
import ImportAnomalies from './import/ImportAnomalies.svelte';
import ImportColumns from './import/ImportColumns.svelte';
import ImportDone from './import/ImportDone.svelte';
import ImportFile from './import/ImportFile.svelte';
import IncomeForm from './incomes/IncomeForm.svelte';
import Incomes from './incomes/Incomes.svelte';
import { transferSettingsFr } from './messages';
import Restore from './restore/Restore.svelte';
import ScenarioForm from './scenarios/ScenarioForm.svelte';
import Scenarios from './scenarios/Scenarios.svelte';
import './seeds';
import Settings from './settings/Settings.svelte';

registerMessages('fr', transferSettingsFr);

/**
 * Routes of the import, restore, settings, incomes, events and scenarios screens. The exact paths ".../new" are
 * listed before the ".../:id" patterns of the same screens (the router tries exact paths first anyway).
 */
export const transferSettingsRoutes: RouteDef[] = [
  { path: '/import/file', screen: 'ImportFile', component: ImportFile },
  { path: '/import/columns', screen: 'ImportColumns', component: ImportColumns },
  { path: '/import/anomalies', screen: 'ImportAnomalies', component: ImportAnomalies },
  { path: '/import/done', screen: 'ImportDone', component: ImportDone },
  { path: '/restore', screen: 'RestoreFile', component: Restore },
  { path: '/settings', screen: 'Settings', component: Settings },
  { path: '/settings/incomes', screen: 'Incomes', component: Incomes },
  { path: '/settings/incomes/new', screen: 'IncomeForm', component: IncomeForm },
  { path: '/settings/incomes/:id', screen: 'IncomeForm', component: IncomeForm },
  { path: '/settings/events', screen: 'Events', component: Events },
  { path: '/settings/events/new', screen: 'EventForm', component: EventForm },
  { path: '/settings/events/:id', screen: 'EventForm', component: EventForm },
  { path: '/settings/scenarios', screen: 'Scenarios', component: Scenarios },
  { path: '/settings/scenarios/new', screen: 'ScenarioForm', component: ScenarioForm },
  { path: '/settings/scenarios/:id', screen: 'ScenarioForm', component: ScenarioForm },
];

/**
 * The flow map opens the income form on a concrete id ("/settings/incomes/salary"). The router creates a
 * placeholder for any flow-map path that no group lists exactly, and that placeholder would win over the
 * ":id" pattern. Listing the concrete path here keeps the real screen on display (see the report: routes.ts
 * should skip placeholders for paths that match a pattern route).
 */
const concretePath = FLOW_MAP.ViveFicheRevenu?.path.split('?')[0];
if (concretePath && !transferSettingsRoutes.some((r) => r.path === concretePath))
  transferSettingsRoutes.push({ path: concretePath, screen: 'IncomeForm', component: IncomeForm });
