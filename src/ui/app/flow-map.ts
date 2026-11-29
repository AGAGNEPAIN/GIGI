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
  OnboardingLangue: done('OnboardingLanguage', '/onboarding/language', 'none'),
  OnboardingVerrouillage: {
    ...done('OnboardingLock', '/onboarding/lock', 'draft'),
    // "Continuer" with a code or biometrics chosen first asks for the code (a screen that is not in the mockups):
    // the button of the mockup is tested from the state after the code was created.
    edgeOverrides: { 'Continuer→OnboardingSolde': { seed: 'draft-lock-ready' } },
  },
  OnboardingSolde: done('OnboardingBalance', '/onboarding/balance', 'draft'),
  OnboardingRevenus: done('OnboardingIncome', '/onboarding/income', 'draft'),
  OnboardingDebutMois: done('OnboardingMonthStart', '/onboarding/month-start', 'draft'),
  ViveOnboardingCharges: done('OnboardingFixedCharges', '/onboarding/fixed-charges', 'draft'),
  OnboardingVariables: done('OnboardingVariable', '/onboarding/variable', 'draft'),
  OnboardingPrets: done('OnboardingLoans', '/onboarding/loans', 'onboarding-loans'),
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
  ViveReglages: built('Settings', '/settings', 'transfer-settings-menu'),
  ViveRevenus: built('Incomes', '/settings/incomes', 'transfer-settings'),
  ViveFicheRevenu: built('IncomeForm', '/settings/incomes/salary', 'transfer-settings'),
  ViveEvenements: built('Events', '/settings/events', 'transfer-settings'),
  ViveEvenementNouveau: built(
    'EventForm',
    `/settings/events/new?name=${encodeURIComponent('Déménagement')}&date=2027-03-01&items=new-rent,rent`,
    'transfer-settings-event-form',
  ),
  ViveScenarios: built('Scenarios', '/settings/scenarios', 'transfer-settings'),
  ViveScenarioNouveau: built(
    'ScenarioForm',
    `/settings/scenarios/new?name=${encodeURIComponent('Sans voiture')}&remove=car,fuel`,
    'transfer-settings-scenario-form',
  ),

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
  ViveAccueilBandeaux: {
    screen: 'Home',
    path: '/home',
    seed: 'fiction-banners',
    implemented: true,
  },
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
    path: '/checkpoint?amount=118450',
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
    path: '/simulate/spread?amount=79100&date=2026-11-20',
    seed: 'fiction',
    implemented: true,
  },

  // Group 4 — items, monthly table, closing (src/ui/screens/items-table-closing)
  ViveTableau: built('Table', '/table'),
  ViveNouveauPoste: {
    ...built('NewItem', '/items/new'),
    edgeOverrides: {
      'Annuler→ViveSimulerNon': { path: '/items/new?from=simulate&amount=70000&date=2026-11-20' },
    },
  },
  ViveFichePoste: built('ItemForm', '/items/rent', 'items-form'),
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
    '/items/new/savings?label=Voyage&category=Épargne&amount=10000&date=2026-12-28&goal=120000',
  ),
  ViveCloture: built('Closing', '/closing/2026-10'),
  ViveClotureConfirmee: built('ClosingDone', '/closing/2026-10/done', 'fiction-closed'),
};
