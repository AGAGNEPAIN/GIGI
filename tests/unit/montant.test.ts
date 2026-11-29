import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { Montant } from '../../src/moteur/montant';

describe('Montant (essai Dinero)', () => {
  it('partage 50 % d’un montant impair sans perdre un centime', () => {
    const parts = Montant.depuisUnitesMineures(10001).repartir([50, 50]);
    expect(parts.map((p) => p.unites)).toEqual([5001, 5000]);
  });
  it('étale 1 000,00 sur 3 mensualités', () => {
    const parts = Montant.depuisUnitesMineures(100000).repartir([1, 1, 1]);
    expect(parts.map((p) => p.unites)).toEqual([33334, 33333, 33333]);
  });
  it('formate en euros', () => {
    expect(Montant.depuisUnitesMineures(-28000).formater('fr-FR').replace(/\s/g, ' ')).toContain(
      '280,00',
    );
  });
  it('propriété : somme des parts = total', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -10_000_000, max: 10_000_000 }),
        fc.integer({ min: 1, max: 36 }),
        (total, n) => {
          const parts = Montant.depuisUnitesMineures(total).repartir(Array(n).fill(1));
          expect(parts.reduce((s, p) => s + p.unites, 0)).toBe(total);
        },
      ),
    );
  });
});
