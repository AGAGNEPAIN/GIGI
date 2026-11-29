/**
 * Maps every screen of the mockup flow map (flows.html) to what the app shows.
 * The navigation test reads this table: for each declared button it opens `path` with `seed`, clicks the button
 * and checks that the destination screen is on display (`data-screen` equals the destination's `screen`).
 *
 * Several mockup screens are states of one real screen (the four "Can I afford it?" verdicts, the home variants):
 * they share a `screen` name and differ by `path` (query parameters force the state) and `seed`.
 */
export interface FlowScreen {
  /** The `data-screen` attribute of the real screen. */
  screen: string;
  /** Hash path (with query) that opens the screen in the state of this mockup. */
  path: string;
  /** Named seed pre-loaded into an empty app (see seeds.ts). */
  seed: string;
  /** "Today" for the test, when the mockup depends on it. */
  today?: string;
  /**
   * Some screens have buttons that lead elsewhere depending on the data (e.g. "Validate my balance" goes to the
   * confirmation screen for an unusual balance and to the saved screen otherwise). The key is "<button label>→<destination id>";
   * the override says how to open the screen for that button.
   */
  edgeOverrides?: Record<string, { path?: string; seed?: string; today?: string }>;
  /** False until the screen is built: the navigation test skips unbuilt screens (and a test lists what is missing). */
  implemented: boolean;
}

const todo = (screen: string, path: string, seed = 'fiction'): FlowScreen => ({
  screen,
  path,
  seed,
  implemented: false,
});

/** A built screen of group 1 (onboarding): same entry, marked implemented. */
const done = (screen: string, path: string, seed: string): FlowScreen => ({
  screen,
  path,
  seed,
  today: '2026-11-28',
  implemented: true,
});

const built = (screen: string, path: string, seed = 'fiction'): FlowScreen => ({
  screen,
  path,
  seed,
  implemented: true,
});

/** One entry per node id of flows.html. A screen group replaces its entries with `implemented: true` ones. */
export const FLOW_MAP: Record<string, FlowScreen> = {
  // Group 1 — first launch / onboarding (src/ui/screens/onboarding)
  ViveOnboardingAccueil: done('Welcome', '/start', 'none'),
  OnboardingReprise: done('ResumeDraft', '/start', 'draft'),
  OnboardingBienvenue1: done('Intro1', '/onboarding/intro/1', 'none'),
  OnboardingBienvenue2: done('Intro2', '/onboarding/intro/2', 'none'),
  OnboardingBienvenue3: done('Intro3', '/onboarding/intro/3', 'none'),
  OnboardingLangue: done('OnboardingLanguage', '/onboarding/language', 'draft'),
  OnboardingVerrouillage: done('OnboardingLock', '/onboarding/lock', 'draft'),
  OnboardingSolde: done('OnboardingBalance', '/onboarding/balance', 'draft'),
  OnboardingRevenus: done('OnboardingIncome', '/onboarding/income', 'draft'),
  OnboardingDebutMois: done('OnboardingMonthStart', '/onboarding/month-start', 'draft'),
  ViveOnboardingCharges: done('OnboardingFixedCharges', '/onboarding/fixed-charges', 'draft'),
  OnboardingVariables: done('OnboardingVariable', '/onboarding/variable', 'draft'),
  OnboardingPrets: done('OnboardingLoans', '/onboarding/loans', 'draft'),
  OnboardingAnnuels: done('OnboardingAnnual', '/onboarding/annual', 'draft'),
  OnboardingPartage: done('OnboardingSharing', '/onboarding/sharing', 'draft'),
  OnboardingNonSuivies: done('OnboardingProvision', '/onboarding/provision', 'draft'),
  OnboardingRappel: done('OnboardingReminder', '/onboarding/reminder', 'draft'),
  OnboardingVerification: done('OnboardingReview', '/onboarding/review', 'draft'),

  // Group 2 — import, restore, settings, income, events, scenarios (src/ui/screens/transfer-settings)
  // `?demo=` is a test hook (VITE_TEST_HOOKS=1 only): it loads a built-in sample file (see demo-files.ts there).
  ImportFichier: built('ImportFile', '/import/file?demo=sample', 'none'),
  ImportColonnes: built('ImportColumns', '/import/columns?demo=sample', 'none'),
  ImportAnomalies: {
    ...built('ImportAnomalies', '/import/anomalies?demo=sample', 'none'),
    // With no budget yet the items wait in the onboarding draft; with one they can be opened in their form.
    edgeOverrides: { 'Corriger les anomalies d’abord→ViveFichePoste': { seed: 'fiction' } },
  },
  ImportTermine: built('ImportDone', '/import/done?demo=sample', 'none'),
  RestaurerFichier: {
    ...built('RestoreFile', '/restore?demo=valid', 'none'),
    edgeOverrides: {
      'Restaurer (version incompatible)→RestaurerErreur': { path: '/restore?demo=incompatible' },
    },
  },
  RestaurerErreur: built('RestoreError', '/restore?demo=incompatible-error', 'none'),
  // The tests of the foundation only know the built-in seeds, so the map uses `fiction`; the two edges that need
  // events and scenarios open the screen with the group's own seed `transfer-settings` (see seeds.ts there).
  ViveReglages: built('Settings', '/settings'),
  ViveRevenus: built('Incomes', '/settings/incomes'),
  ViveFicheRevenu: built('IncomeForm', '/settings/incomes/salary'),
  ViveEvenements: {
    ...built('Events', '/settings/events'),
    edgeOverrides: { 'Déménagement→ViveEvenementNouveau': { seed: 'transfer-settings' } },
  },
  ViveEvenementNouveau: built(
    'EventForm',
    `/settings/events/new?name=${encodeURIComponent('Déménagement')}&date=2027-03-01&items=rent`,
  ),
  ViveScenarios: {
    ...built('Scenarios', '/settings/scenarios'),
    edgeOverrides: { 'Sans voiture→ViveSimulerNon': { seed: 'transfer-settings' } },
  },
  ViveScenarioNouveau: built(
    'ScenarioForm',
    `/settings/scenarios/new?name=${encodeURIComponent('Sans voiture')}&remove=car,fuel`,
  ),

  // Group 3 — home, checkpoint, simulate, curve (src/ui/screens/home-checkpoint-simulate)
  PisteVive: todo('Home', '/home'),
  ViveAccueilRisque: todo('Home', '/home?demo=risk'),
  ViveAccueilBandeaux: todo('Home', '/home', 'fiction-stale'),
  ViveAccueilPremier: todo('Home', '/home', 'fiction-no-provision'),
  ViveAujourdhui: todo('Today', '/today'),
  ViveCourbe: todo('Curve', '/curve'),
  ViveMoisRisque: todo('RiskyMonth', '/risky-month/2026-11'),
  ViveMajSolde: todo('Checkpoint', '/checkpoint'),
  ViveMajSoldeRecent: todo('Checkpoint', '/checkpoint?demo=recent'),
  ViveConfirmer: todo('ConfirmBalance', '/checkpoint/confirm'),
  ViveEnregistre: todo('CheckpointSaved', '/checkpoint/saved'),
  ViveSimulerOui: todo('Simulate', '/simulate?amount=30000&date=2026-11-20'),
  ViveSimulerJuste: todo('Simulate', '/simulate?amount=60000&date=2026-11-20'),
  ViveSimulerNon: todo('Simulate', '/simulate?amount=70000&date=2026-11-20'),
  ViveSimulerSansProvision: todo(
    'Simulate',
    '/simulate?amount=60000&date=2026-11-20',
    'fiction-no-provision',
  ),
  ViveSimulerEtaler: todo('SimulateSpread', '/simulate/spread?amount=60000&date=2026-11-20'),

  // Group 4 — items, monthly table, closing (src/ui/screens/items-table-closing)
  ViveTableau: todo('Table', '/table'),
  ViveNouveauPoste: todo('NewItem', '/items/new'),
  ViveFichePoste: todo('ItemForm', '/items/rent'),
  ViveFichePonctuel: todo('ItemForm', '/items/new/one-off'),
  ViveFicheVariable: todo('ItemForm', '/items/new/variable'),
  ViveFicheEpargne: todo('ItemForm', '/items/new/savings'),
  ViveCloture: todo('Closing', '/closing/2026-10'),
  ViveClotureConfirmee: todo('ClosingDone', '/closing/2026-10/done'),
};
