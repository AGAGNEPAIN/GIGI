import type { BudgetData, Income } from '../../../engine';
import { fictionalBudget } from '../../../demo/fiction';
import { registerSeed } from '../../app/seeds';

/**
 * The fictional budget with what the settings screens show in the mockups: a salary with two amounts in its
 * history, a yearly bonus, a one-off income, an old backup.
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
    label: "Vente d'un vélo",
    type: 'one-off',
    periodicity: 'one-off',
    start: '2026-12-05',
    versions: [{ effectiveFrom: '2026-12-05', amount: 15000 }],
  };
  const data: BudgetData = {
    ...base,
    incomes: [salary, bonus, bike],
    items: [
      // The rent and the car insurance are called by their short names in the lists of the mockups.
      ...base.items.map((i) =>
        i.id === 'rent'
          ? { ...i, label: 'Loyer' }
          : i.id === 'car'
            ? { ...i, label: 'Assurance' }
            : i,
      ),
    ],
  };
  return {
    data,
    today: '2026-11-28',
    settings: { lastBackupDay: '2026-10-25', reminderDay: 1 },
  };
}

/** The settings menu: one income, a monthly reminder and a backup 34 days old. */
export function transferSettingsMenuSeed(): ReturnType<typeof transferSettingsSeed> {
  const full = transferSettingsSeed();
  return { ...full, data: { ...full.data, incomes: fictionalBudget().incomes } };
}

registerSeed('transfer-settings-menu', () => {
  const s = transferSettingsMenuSeed();
  return { data: s.data, today: s.today, settings: s.settings };
});
registerSeed('transfer-settings', () => {
  const s = transferSettingsSeed();
  return { data: s.data, today: s.today, settings: s.settings };
});
