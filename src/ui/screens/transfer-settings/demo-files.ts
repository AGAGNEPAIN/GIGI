import type { BudgetData, Item } from '../../../engine';
import { closeMonth } from '../../../engine/closing';
import { fictionalBudget } from '../../../demo/fiction';
import { createBackup } from '../../../import-export';
import { CURRENT_SCHEMA_VERSION } from '../../../storage/schema';

/**
 * Built-in sample files for deterministic tests and demos. They are only reachable through `?demo=...` and only
 * when the build has `VITE_TEST_HOOKS=1` (see `demoName`). Every value is fictional.
 */
export const DEMO_BACKUP_VALID_NAME = 'gigi-sauvegarde-2026-11-20.json';
export const DEMO_BACKUP_NEWER_NAME = 'gigi-sauvegarde-2027-02-02.json';
export const DEMO_IMPORT_NAME = 'budget-2026.csv';
export const DEMO_IMPORT_SHEET_FILE = 'budget-2026.xlsx';

const monthly = (
  id: string,
  label: string,
  category: string,
  euros: number,
  day: number,
): Item => ({
  id,
  label,
  category,
  type: 'recurring',
  periodicity: 'monthly',
  dayOfMonth: day,
  start: '2026-01-01',
  versions: [{ effectiveFrom: '2026-01-01', amount: euros * 100 }],
});

/**
 * The fictional budget as the mockups show a backup: one income, nine items, six balances and three closed months
 * (the same data with two more items, four earlier balances and August to October closed).
 */
export function demoBackupBudget(): BudgetData {
  const base = fictionalBudget();
  let data: BudgetData = {
    ...base,
    items: [
      ...base.items,
      monthly('mobile', 'Mobile', 'Télécom', 20, 8),
      monthly('water', 'Eau', 'Énergie', 35, 22),
    ],
    checkpoints: [
      { id: 'cp-jun', date: '2026-06-15', amount: 90000 },
      { id: 'cp-jul', date: '2026-07-15', amount: 95000 },
      { id: 'cp-aug', date: '2026-08-15', amount: 100000 },
      { id: 'cp-sep', date: '2026-09-15', amount: 110000 },
      ...base.checkpoints,
    ],
  };
  for (const month of ['2026-08', '2026-09', '2026-10'] as const) data = closeMonth(data, month);
  return data;
}

/** A valid backup of the fictional budget. */
export function demoBackupValid(): string {
  return createBackup(demoBackupBudget(), '2026-11-20');
}

/** A backup written by a newer version of the app (two versions ahead): it must be refused untouched. */
export function demoBackupIncompatible(): string {
  const file = JSON.parse(createBackup(demoBackupBudget(), '2027-02-02')) as Record<
    string,
    unknown
  >;
  file.schemaVersion = CURRENT_SCHEMA_VERSION + 2;
  return JSON.stringify(file);
}

/**
 * A spreadsheet export with 11 different items for November 2026, "Internet" twice with the same amount, an
 * annual insurance entered as monthly (high value) and a total row that does not match the sum of the lines.
 */
export function demoImportCsv(): string {
  return [
    'Libellé,Montant,Mois',
    'Loyer,800,2026-11',
    'Assurance habitation,1200,2026-11',
    'Courses,250,2026-11',
    'Mutuelle,120,2026-11',
    'Carburant,95,2026-11',
    'Électricité,90,2026-11',
    'Assurance auto,85,2026-11',
    'Mobile,80,2026-11',
    'Eau,60,2026-11',
    'Internet,30,2026-11',
    'Internet,30,2026-11',
    'Abonnements,25,2026-11',
    'Total,2980,2026-11',
  ].join('\n');
}

type Cell = string | number;

/**
 * The spreadsheet behind `?demo=sample` (what the mockups show): one sheet "Budget 2026" with 48 lines of three
 * columns, 11 items over five months, "Internet" twice in November with the same amount, "Assurance habitation"
 * at 1 200 (an annual amount in a monthly item?) and a November total of 2 480 against 2 360 for its lines.
 * Four items (groceries, health cover, mobile, subscriptions) were last seen in October, so November adds up
 * to 2 360 while the median amount keeps the rent from being flagged as a high value.
 */
export function demoImportSheets(): { name: string; rows: Cell[][] }[] {
  const header: Cell[] = ['Libellé', 'Montant', 'Mois'];
  const lines = (month: string, items: [string, number][]): Cell[][] =>
    items.map(([label, amount]) => [label, amount, month]);
  const november: [string, number][] = [
    ['Loyer', 800],
    ['Électricité', 90],
    ['Internet', 30],
    ['Assurance habitation', 1200],
    ['Assurance auto', 85],
    ['Carburant', 95],
    ['Eau', 60],
  ];
  const all: [string, number][] = [
    ...november,
    ['Courses', 250],
    ['Mutuelle', 120],
    ['Mobile', 80],
    ['Abonnements', 25],
  ];
  const july: [string, number][] = [
    ['Loyer', 800],
    ['Assurance habitation', 1200],
    ['Électricité', 90],
    ['Internet', 30],
    ['Eau', 60],
    ['Assurance auto', 85],
  ];
  return [
    {
      name: 'Budget 2026',
      rows: [
        header,
        ...lines('2026-11', november),
        ['Internet', 30, '2026-11'],
        ['Total', 2480, '2026-11'],
        ...lines('2026-10', all),
        ...lines('2026-09', all),
        ...lines('2026-08', all),
        ...lines('2026-07', july),
      ],
    },
  ];
}
