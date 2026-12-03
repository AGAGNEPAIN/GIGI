import type { BudgetData } from '../../engine';
import { fictionalBudget, fictionalBudgetWithoutProvision } from '../../demo/fiction';
import type { AppSettings, Draft } from '../../storage/repository';

/** What a test or demo can pre-load into an empty app, by name (`?seed=fiction`). */
export interface Seed {
  data?: BudgetData;
  settings?: Partial<AppSettings>;
  draft?: Draft;
  /** Overrides "today" (YYYY-MM-DD). */
  today?: string;
}

const withEnvelope = (data: BudgetData, monthly: number): BudgetData => ({
  ...data,
  budget: { ...data.budget, untrackedMonthly: monthly },
});

const seeds: Record<string, () => Seed> = {
  none: () => ({}),
  fiction: () => ({ data: fictionalBudget(), today: '2026-11-28' }),
  'fiction-no-provision': () => ({ data: fictionalBudgetWithoutProvision(), today: '2026-11-28' }),
  // A chosen envelope in line with the measured pace, one well under it (over budget), and no measure at all.
  'fiction-envelope': () => ({
    data: withEnvelope(fictionalBudget(), 100000),
    today: '2026-11-28',
  }),
  'fiction-envelope-over': () => ({
    data: withEnvelope(fictionalBudget(), 40000),
    today: '2026-11-28',
  }),
  'fiction-envelope-empty': () => ({
    data: withEnvelope(fictionalBudgetWithoutProvision(), 100000),
    today: '2026-11-28',
  }),
  'fiction-stale': () => ({
    data: fictionalBudget(),
    today: '2026-12-26',
    settings: { lastBackupDay: '2026-10-26' },
  }),
};

/** Screen groups add the seeds their screens need (e.g. an onboarding draft) from their own folder. */
export function registerSeed(name: string, seed: () => Seed): void {
  seeds[name] = seed;
}

export function getSeed(name: string): Seed | undefined {
  return seeds[name]?.();
}
