import { add, allocate, dinero, subtract, toSnapshot, type Dinero } from 'dinero.js';

/** Couche « Montant » : seul fichier du moteur qui connaît Dinero. Valeurs en unités mineures (entiers sûrs). */
export interface Devise {
  code: string;
  exposant: number;
}
export const EUR: Devise = { code: 'EUR', exposant: 2 };

function verifier(unites: number): number {
  if (!Number.isSafeInteger(unites))
    throw new RangeError('Montant : entier sûr attendu (unités mineures)');
  return unites;
}

export class Montant {
  private constructor(private readonly d: Dinero<number>) {}

  static depuisUnitesMineures(unites: number, devise: Devise = EUR): Montant {
    verifier(unites);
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
    const r = new Montant(add(this.d, autre.d));
    verifier(r.unites);
    return r;
  }
  moins(autre: Montant): Montant {
    const r = new Montant(subtract(this.d, autre.d));
    verifier(r.unites);
    return r;
  }
  /** Répartit selon des ratios entiers ≥ 0 (somme > 0) ; la somme des parts égale toujours le total. */
  repartir(ratios: number[]): Montant[] {
    if (ratios.length === 0) throw new RangeError('repartir : aucun ratio');
    if (!ratios.every((r) => Number.isSafeInteger(r) && r >= 0))
      throw new RangeError('repartir : ratios entiers ≥ 0 attendus');
    if (ratios.every((r) => r === 0)) throw new RangeError('repartir : somme des ratios nulle');
    return allocate(this.d, ratios).map((p) => new Montant(p));
  }
  /** Formatage décimal construit depuis les entiers (aucun flottant), passé à Intl pour la mise en forme. */
  formater(langue = 'fr-FR'): string {
    const { amount, currency } = toSnapshot(this.d);
    const e = currency.exponent;
    const abs = String(Math.abs(amount)).padStart(e + 1, '0');
    const decimal = (amount < 0 ? '-' : '') + (e ? `${abs.slice(0, -e)}.${abs.slice(-e)}` : abs);
    return new Intl.NumberFormat(langue, {
      style: 'currency',
      currency: currency.code,
      minimumFractionDigits: e,
      maximumFractionDigits: e,
    }).format(decimal as unknown as number);
  }
}
