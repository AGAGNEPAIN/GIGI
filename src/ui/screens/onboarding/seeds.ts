import { registerSeed } from '../../app/seeds';
import {
  initialState,
  setEnd,
  setShare,
  upsertAnnual,
  upsertCharge,
  upsertIncome,
  type OnboardingState,
} from './onboarding-state';

/** Test and demo data: a completed set of answers (the brief's fictional data set), made of made-up amounts only. */
export function sampleAnswers(): OnboardingState {
  let s = initialState('fr-FR');
  s = { ...s, balance: 300000, monthStart: { mode: 'salary', day: 28 } };
  s = upsertIncome(s, {
    id: 'salary',
    label: 'Salaire',
    amount: 240000,
    day: 28,
    periodicity: 'monthly',
    type: 'base',
  });
  const fixed: [string, string, string, string, number, number][] = [
    ['rent', 'Loyer ou crédit', 'Logement', 'rent', 800, 5],
    ['power', 'Électricité', 'Énergie', 'power', 90, 10],
    ['internet', 'Internet', 'Télécom', 'internet', 30, 12],
    ['car', 'Assurance auto', 'Assurances', 'carInsurance', 40, 15],
    ['subs', 'Abonnements', 'Abonnements', 'subscriptions', 25, 20],
    ['loan', 'Crédit conso', 'Prêts', 'consumerLoan', 25, 8],
  ];
  for (const [id, label, category, templateId, euros, day] of fixed)
    s = upsertCharge(s, {
      id,
      templateId,
      label,
      category,
      amount: euros * 100,
      day,
      periodicity: 'monthly',
    });
  s = setEnd(s, 'loan', '2028-03-31');
  s = upsertAnnual(s, {
    id: 'tax',
    label: 'Taxe foncière',
    category: 'Dépenses annuelles',
    amount: 30000,
    month: 9,
    day: 15,
    spread: 10,
  });
  s = { ...s, sharing: { enabled: true, person: 'Alex', shares: [] } };
  s = setShare(setShare(s, 'rent', 5000), 'power', 5000);
  s = { ...s, reminder: { enabled: true, day: 1 } };
  return { ...s, savedAt: '2026-11-28T21:14' };
}

/** Answers up to the month start: what the resume screen shows after "step 5 done". */
export function partialAnswers(): OnboardingState {
  const full = sampleAnswers();
  return {
    ...initialState('fr-FR'),
    balance: full.balance,
    incomes: full.incomes,
    monthStart: full.monthStart,
    seq: full.seq,
    savedAt: '2026-11-28T21:14',
  };
}

// An onboarding stopped at step 6 (the resume screen), and a completed one (every step opens with its answers).
/** The same answers with five fixed charges of 985 EUR, no loan (so no end date) and a balance of 1 800 EUR. */
export function mockupAnswers(): OnboardingState {
  const full = sampleAnswers();
  const charges = full.charges.filter((c) => c.id !== 'loan');
  const ends = { ...full.ends };
  delete ends.loan;
  return { ...full, balance: 180000, charges, ends };
}

// `draft` stops at step 6 but already holds every answer of the mockups' fictional data set, so each step screen shows
// the figures of its mockup; `draft-partial` holds only what the first five steps produce.
registerSeed('draft', () => ({
  today: '2026-11-28',
  draft: { step: 'fixed-charges', state: mockupAnswers() },
}));
registerSeed('draft-partial', () => ({
  today: '2026-11-28',
  draft: { step: 'fixed-charges', state: partialAnswers() },
}));
registerSeed('onboarding-full', () => ({
  today: '2026-11-28',
  draft: { step: 'review', state: sampleAnswers() },
}));

/** The loans mockup's own data: a consumer loan and a gym membership that end, and the rent that does not. */
registerSeed('onboarding-loans', () => {
  let s = { ...mockupAnswers(), charges: [] as OnboardingState['charges'], ends: {} };
  const charge = (id: string, label: string, category: string, templateId: string, euros: number) =>
    upsertCharge(s, {
      id,
      templateId,
      label,
      category,
      amount: euros * 100,
      day: 5,
      periodicity: 'monthly',
    });
  s = charge('loan', 'Crédit conso', 'Prêts', 'consumerLoan', 120);
  s = setEnd(s, 'loan', '2028-03-31');
  s = charge('sport', 'Sport', 'Abonnements', 'gym', 25);
  s = setEnd(s, 'sport', '2027-08-31');
  s = charge('rent', 'Loyer ou crédit', 'Logement', 'rent', 800);
  return { today: '2026-11-28', draft: { step: 'loans', state: s } };
});
