import { diffDays, expectedBalance } from '../../../engine';
import { registerSeed } from '../../app/seeds';
import {
  buildBudget,
  initialState,
  setEnd,
  setShare,
  upsertAnnual,
  upsertCharge,
  upsertIncome,
  upsertVariable,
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
  s = upsertVariable(s, {
    id: 'groceries',
    templateId: 'groceries',
    label: 'Courses',
    category: 'Courses',
    amount: 25000,
  });
  s = upsertVariable(s, {
    id: 'fuel',
    templateId: 'fuel',
    label: 'Carburant',
    category: 'Transport',
    amount: 6000,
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
  s = setShare(setShare(s, 'rent', 5000), 'groceries', 5000);
  // The earlier balance is the one that gives an untracked spending of 33 per day (like the brief's data set).
  const today = '2026-11-28';
  const date = '2026-10-28';
  const probe = buildBudget({ ...s, earlier: { amount: 0, date } }, today);
  const amount = 300000 + 3300 * diffDays(date, today) - expectedBalance(probe, date, 0, today);
  s = {
    ...s,
    earlier: { amount, date },
    reminder: { enabled: true, day: 1, permission: 'granted' },
  };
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
registerSeed('draft', () => ({
  today: '2026-11-28',
  draft: { step: 'fixed-charges', state: partialAnswers() },
}));
registerSeed('onboarding-full', () => ({
  today: '2026-11-28',
  draft: { step: 'review', state: sampleAnswers() },
}));
