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
  // The states come from the data (seeds) and from real inputs (`amount` in minor units, `date`), never from flags.
  PisteVive: { screen: 'Home', path: '/home', seed: 'fiction', implemented: true },
  // "fiction-overdraft" (src/ui/screens/home-checkpoint-simulate/seeds.ts): low balance, the end of the month is below zero.
  ViveAccueilRisque: {
    screen: 'Home',
    path: '/home',
    seed: 'fiction-overdraft',
    today: '2026-11-20',
    implemented: true,
  },
  ViveAccueilBandeaux: { screen: 'Home', path: '/home', seed: 'fiction-stale', implemented: true },
  ViveAccueilPremier: {
    screen: 'Home',
    path: '/home',
    seed: 'fiction-no-provision',
    implemented: true,
  },
  ViveAujourdhui: { screen: 'Today', path: '/today', seed: 'fiction', implemented: true },
  // The curve lists "Novembre 2026" only when that month is at risk: it needs the overdraft data.
  ViveCourbe: {
    screen: 'Curve',
    path: '/curve',
    seed: 'fiction-overdraft',
    today: '2026-11-20',
    implemented: true,
  },
  ViveMoisRisque: {
    screen: 'RiskyMonth',
    path: '/risky-month/2026-11',
    seed: 'fiction-overdraft',
    today: '2026-11-20',
    implemented: true,
  },
  ViveMajSolde: {
    screen: 'Checkpoint',
    path: '/checkpoint',
    seed: 'fiction',
    implemented: true,
    // 3,011 € is close to the expected 3,440.71 € on 28 Nov (consistent); 11,840 € is far from it (unusual).
    edgeOverrides: {
      'Valider mon solde (cohérent)→ViveEnregistre': { path: '/checkpoint?amount=301100' },
      'Valider mon solde (inhabituel)→ViveConfirmer': { path: '/checkpoint?amount=1184000' },
    },
  },
  // Three days after the previous balance (15 Nov): the form shows the "recent" message.
  ViveMajSoldeRecent: {
    screen: 'Checkpoint',
    path: '/checkpoint?amount=118450&date=2026-11-18',
    seed: 'fiction',
    implemented: true,
  },
  ViveConfirmer: {
    screen: 'ConfirmBalance',
    path: '/checkpoint/confirm?amount=1184000&date=2026-11-28',
    seed: 'fiction',
    implemented: true,
  },
  ViveEnregistre: {
    screen: 'CheckpointSaved',
    path: '/checkpoint/saved',
    seed: 'fiction',
    implemented: true,
  },
  // With the fiction data 300 € is "yes", 600 € is "tight" and 700 € is "no" (tests/unit/screens/home-checkpoint-simulate).
  ViveSimulerOui: {
    screen: 'Simulate',
    path: '/simulate?amount=30000&date=2026-11-20',
    seed: 'fiction',
    implemented: true,
  },
  ViveSimulerJuste: {
    screen: 'Simulate',
    path: '/simulate?amount=60000&date=2026-11-20',
    seed: 'fiction',
    implemented: true,
  },
  ViveSimulerNon: {
    screen: 'Simulate',
    path: '/simulate?amount=70000&date=2026-11-20',
    seed: 'fiction',
    implemented: true,
  },
  ViveSimulerSansProvision: {
    screen: 'Simulate',
    path: '/simulate?amount=60000&date=2026-11-20',
    seed: 'fiction-no-provision',
    implemented: true,
  },
  ViveSimulerEtaler: {
    screen: 'SimulateSpread',
    path: '/simulate/spread?amount=60000&date=2026-11-20',
    seed: 'fiction',
    implemented: true,
  },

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
