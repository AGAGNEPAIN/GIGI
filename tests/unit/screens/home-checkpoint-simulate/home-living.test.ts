import { describe, expect, it } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { homeView } from '../../../../src/ui/screens/home-checkpoint-simulate/home-model';

const TODAY = '2026-11-28';

describe('home: life envelope', () => {
  it('without envelope: an invitation to set one', () => {
    expect(homeView(fictionalBudget(), TODAY)!.inviteEnvelope).toBe(true);
  });
  it('with an envelope: no invitation, and what is left of it is part of what can be spent', () => {
    const d = fictionalBudget();
    const v = homeView({ ...d, budget: { ...d.budget, untrackedMonthly: 100000 } }, TODAY)!;
    expect(v.inviteEnvelope).toBe(false);
    expect(v.today.untracked).toBeGreaterThan(0);
    expect(v.today.left).toBe(v.today.variable + v.today.untracked + v.today.spare);
  });
});
