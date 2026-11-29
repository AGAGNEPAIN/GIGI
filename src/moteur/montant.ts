import { add, allocate, dinero, subtract, toSnapshot, type Dinero } from 'dinero.js';

/** Couche « Montant » : seul fichier du moteur qui connaît Dinero. Valeurs en unités mineures (entiers). */
export interface Devise {
  code: string;
  exposant: number;
}
export const EUR: Devise = { code: 'EUR', exposant: 2 };

export class Montant {
  private constructor(private readonly d: Dinero<number>) {}

  static depuisUnitesMineures(unites: number, devise: Devise = EUR): Montant {
    if (!Number.isInteger(unites)) throw new Error('Montant : entier attendu (unités mineures)');
    return new Montant(
      dinero({
        amount: unites,
        currency: { code: devise.code, base: 10, exponent: devise.exposant },
      }),
    );
  }
  get unites(): number {
    return toSnapshot(this.d).amount;
  }
  get devise(): Devise {
    const c = toSnapshot(this.d).currency;
    return { code: c.code, exposant: c.exponent };
  }
  plus(autre: Montant): Montant {
    return new Montant(add(this.d, autre.d));
  }
  moins(autre: Montant): Montant {
    return new Montant(subtract(this.d, autre.d));
  }
  /** Répartit selon des ratios entiers ; la somme des parts égale toujours le total. */
  repartir(ratios: number[]): Montant[] {
    return allocate(this.d, ratios).map((p) => new Montant(p));
  }
  formater(langue = 'fr-FR'): string {
    const { amount, currency } = toSnapshot(this.d);
    return new Intl.NumberFormat(langue, { style: 'currency', currency: currency.code }).format(
      amount / 10 ** currency.exponent,
    );
  }
}
