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

const built = (screen: string, path: string, seed = 'fiction'): FlowScreen => ({
  screen,
  path,
  seed,
  implemented: true,
});

/** One entry per node id of flows.html. A screen group replaces its entries with `implemented: true` ones. */
export const FLOW_MAP: Record<string, FlowScreen> = {
  // Group 1 — first launch / onboarding (src/ui/screens/onboarding)
  ViveOnboardingAccueil: todo('Welcome', '/start', 'none'),
  OnboardingReprise: todo('ResumeDraft', '/start', 'none'),
  OnboardingBienvenue1: todo('Intro1', '/onboarding/intro/1', 'none'),
  OnboardingBienvenue2: todo('Intro2', '/onboarding/intro/2', 'none'),
  OnboardingBienvenue3: todo('Intro3', '/onboarding/intro/3', 'none'),
  OnboardingLangue: todo('OnboardingLanguage', '/onboarding/language', 'none'),
  OnboardingVerrouillage: todo('OnboardingLock', '/onboarding/lock', 'none'),
  OnboardingSolde: todo('OnboardingBalance', '/onboarding/balance', 'none'),
  OnboardingRevenus: todo('OnboardingIncome', '/onboarding/income', 'none'),
  OnboardingDebutMois: todo('OnboardingMonthStart', '/onboarding/month-start', 'none'),
  ViveOnboardingCharges: todo('OnboardingFixedCharges', '/onboarding/fixed-charges', 'none'),
  OnboardingVariables: todo('OnboardingVariable', '/onboarding/variable', 'none'),
  OnboardingPrets: todo('OnboardingLoans', '/onboarding/loans', 'none'),
  OnboardingAnnuels: todo('OnboardingAnnual', '/onboarding/annual', 'none'),
  OnboardingPartage: todo('OnboardingSharing', '/onboarding/sharing', 'none'),
  OnboardingNonSuivies: todo('OnboardingProvision', '/onboarding/provision', 'none'),
  OnboardingRappel: todo('OnboardingReminder', '/onboarding/reminder', 'none'),
  OnboardingVerification: todo('OnboardingReview', '/onboarding/review', 'none'),

  // Group 2 — import, restore, settings, income, events, scenarios (src/ui/screens/transfer-settings)
  ImportFichier: todo('ImportFile', '/import/file', 'none'),
  ImportColonnes: todo('ImportColumns', '/import/columns', 'none'),
  ImportAnomalies: todo('ImportAnomalies', '/import/anomalies', 'none'),
  ImportTermine: todo('ImportDone', '/import/done', 'none'),
  RestaurerFichier: todo('RestoreFile', '/restore', 'none'),
  RestaurerErreur: todo('RestoreError', '/restore?demo=incompatible', 'none'),
  ViveReglages: todo('Settings', '/settings'),
  ViveRevenus: todo('Incomes', '/settings/incomes'),
  ViveFicheRevenu: todo('IncomeForm', '/settings/incomes/salary'),
  ViveEvenements: todo('Events', '/settings/events'),
  ViveEvenementNouveau: todo('EventForm', '/settings/events/new'),
  ViveScenarios: todo('Scenarios', '/settings/scenarios'),
  ViveScenarioNouveau: todo('ScenarioForm', '/settings/scenarios/new'),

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
  ViveTableau: built('Table', '/table'),
  ViveNouveauPoste: {
    ...built('NewItem', '/items/new'),
    edgeOverrides: {
      'Annuler→ViveSimulerNon': { path: '/items/new?from=simulate&amount=70000&date=2026-11-20' },
    },
  },
  ViveFichePoste: built('ItemForm', '/items/rent'),
  ViveFichePonctuel: built(
    'ItemForm',
    '/items/new/one-off?label=Réparation voiture&category=Transport&amount=45000&date=2026-12-12',
  ),
  ViveFicheVariable: built(
    'ItemForm',
    '/items/new/variable?label=Courses&category=Alimentation&amount=25000&date=2026-12-01',
  ),
  ViveFicheEpargne: built(
    'ItemForm',
    '/items/new/savings?label=Voyage&category=Épargne&amount=10000&date=2026-12-28',
  ),
  ViveCloture: built('Closing', '/closing/2026-10'),
  ViveClotureConfirmee: built('ClosingDone', '/closing/2026-10/done', 'fiction-closed'),
};
