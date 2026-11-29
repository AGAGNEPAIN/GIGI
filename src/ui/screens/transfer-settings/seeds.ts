import type { BudgetData, BudgetEvent, Income, Item, Scenario } from '../../../engine';
import { fictionalBudget } from '../../../demo/fiction';
import { registerSeed } from '../../app/seeds';
import { extrasUpdate } from './extras';

const monthly = (
  id: string,
  label: string,
  category: string,
  euros: number,
  day: number,
  start: string,
): Item => ({
  id,
  label,
  category,
  type: 'recurring',
  periodicity: 'monthly',
  dayOfMonth: day,
  start,
  versions: [{ effectiveFrom: start, amount: euros * 100 }],
});

const oneOff = (id: string, label: string, euros: number, day: string): Item => ({
  id,
  label,
  category: 'Loisirs',
  type: 'one-off',
  periodicity: 'one-off',
  start: day,
  versions: [{ effectiveFrom: day, amount: euros * 100 }],
});

/**
 * The fictional budget with what the settings screens show in the mockups: a salary with two amounts in its
 * history, a yearly bonus, a one-off income, three events (one switched off), two scenarios, an old backup.
 */
export function transferSettingsSeed(): {
  data: BudgetData;
  settings: Record<string, unknown>;
  today: string;
} {
  const base = fictionalBudget();
  const salary: Income = {
    id: 'salary',
    label: 'Salaire',
    type: 'base',
    periodicity: 'monthly',
    dayOfMonth: 28,
    start: '2024-01-01',
    versions: [
      { effectiveFrom: '2024-01-01', amount: 225000 },
      { effectiveFrom: '2025-01-01', amount: 240000 },
    ],
  };
  const bonus: Income = {
    id: 'bonus',
    label: 'Prime annuelle',
    type: 'bonus',
    periodicity: 'yearly',
    dayOfMonth: 15,
    start: '2025-12-01',
    versions: [{ effectiveFrom: '2025-12-01', amount: 60000 }],
  };
  const bike: Income = {
    id: 'bike',
    label: 'Vente d’un vélo',
    type: 'one-off',
    periodicity: 'one-off',
    start: '2026-12-05',
    versions: [{ effectiveFrom: '2026-12-05', amount: 15000 }],
  };
  const data: BudgetData = {
    ...base,
    incomes: [salary, bonus, bike],
    items: [
      ...base.items,
      monthly('new-rent', 'Nouveau loyer', 'Logement', 950, 5, '2027-03-01'),
      monthly('childcare', 'Garde d’enfant', 'Famille', 60, 3, '2026-09-01'),
      monthly('canteen', 'Cantine', 'Famille', 30, 4, '2026-09-01'),
      oneOff('trip-train', 'Train', 120, '2027-07-05'),
      oneOff('trip-hotel', 'Hôtel', 300, '2027-07-06'),
      oneOff('trip-food', 'Repas', 150, '2027-07-07'),
    ],
    events: [
      {
        id: 'moving',
        name: 'Déménagement',
        date: '2027-03-01',
        activates: ['new-rent'],
        stops: ['rent'],
      },
      {
        id: 'childcare-event',
        name: 'Garde d’enfant',
        date: '2026-09-01',
        end: '2027-06-30',
        activates: ['childcare', 'canteen'],
        stops: [],
      },
    ],
  };
  const parked: BudgetEvent[] = [
    {
      id: 'summer-trip',
      name: 'Voyage d’été',
      date: '2027-07-01',
      end: '2027-07-31',
      activates: ['trip-train', 'trip-hotel', 'trip-food'],
      stops: [],
    },
  ];
  const scenarios: Scenario[] = [
    { id: 'no-car', name: 'Sans voiture', remove: ['car', 'fuel'], changes: [] },
    {
      id: 'new-flat',
      name: 'Nouvel appartement',
      remove: [],
      changes: [{ itemId: 'rent', amount: 95000, effectiveFrom: '2027-03-01' }],
    },
  ];
  return {
    data,
    today: '2026-11-28',
    settings: {
      lastBackupDay: '2026-10-25',
      reminderDay: 1,
      ...extrasUpdate({ scenarios, disabledEvents: parked }),
    },
  };
}

registerSeed('transfer-settings', () => {
  const s = transferSettingsSeed();
  return { data: s.data, today: s.today, settings: s.settings };
});
