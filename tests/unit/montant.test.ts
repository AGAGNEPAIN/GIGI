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

describe('Montant : garde-fous', () => {
  it('refuse les ratios invalides', () => {
    const m = Montant.depuisUnitesMineures(100);
    expect(() => m.repartir([])).toThrow();
    expect(() => m.repartir([0, 0])).toThrow();
    expect(() => m.repartir([-1, 2])).toThrow();
    expect(() => m.repartir([1.5, 1])).toThrow();
    expect(() => m.repartir([NaN, 1])).toThrow();
  });
  it('refuse les entiers non sûrs et les dépassements', () => {
    expect(() => Montant.depuisUnitesMineures(2 ** 53)).toThrow();
    expect(() =>
      Montant.depuisUnitesMineures(Number.MAX_SAFE_INTEGER).plus(Montant.depuisUnitesMineures(1)),
    ).toThrow();
  });
  it('formate sans flottant, négatif et petits montants', () => {
    expect(Montant.depuisUnitesMineures(5, { code: 'EUR', exposant: 2 }).formater('en-US')).toBe(
      '€0.05',
    );
    expect(Montant.depuisUnitesMineures(-28000).formater('en-US')).toBe('-€280.00');
  });
});
