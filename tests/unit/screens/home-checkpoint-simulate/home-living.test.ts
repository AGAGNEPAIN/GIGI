import { describe, expect, it } from 'vitest';
import { fictionalBudget, fictionalBudgetWithoutProvision } from '../../../../src/demo/fiction';
import {
  homeStateTokens,
  homeView,
} from '../../../../src/ui/screens/home-checkpoint-simulate/home-model';

const TODAY = '2026-11-28';
const withEnvelope = (d = fictionalBudget(), monthly = 100000) => ({
  ...d,
  budget: { ...d.budget, untrackedMonthly: monthly },
});

describe('home: life envelope', () => {
  it('without envelope: no status, an invitation', () => {
    const v = homeView(fictionalBudget(), TODAY)!;
    expect(v.living).toBeUndefined();
    expect(v.inviteEnvelope).toBe(true);
  });
  it('with an envelope: status and no invitation', () => {
    const v = homeView(withEnvelope(), TODAY)!;
    expect(v.living).toBeDefined();
    expect(v.inviteEnvelope).toBe(false);
    expect(homeStateTokens(v)).not.toContain('living-over');
  });
  it('over the envelope: living-over', () => {
    const v = homeView(withEnvelope(fictionalBudget(), 40000), TODAY)!;
    expect(v.living!.remaining).toBeLessThan(0);
    expect(homeStateTokens(v)).toContain('living-over');
  });
  it('a single balance: nothing spent yet', () => {
    const v = homeView(withEnvelope(fictionalBudgetWithoutProvision()), TODAY)!;
    expect(v.living!.spent).toBe(0);
  });
});
