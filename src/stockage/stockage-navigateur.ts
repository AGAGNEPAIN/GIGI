import type { Stockage } from './stockage';

type Backend = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

export class ErreurStockage extends Error {}

/** Implémentation web de remplacement (localStorage). Remplacée par `store` de Tauri en phase 6. */
export class StockageNavigateur implements Stockage {
  private readonly fournisseur: () => Backend;
  constructor(
    private readonly prefixe = 'gigi:data:',
    backend?: Backend,
  ) {
    this.fournisseur = () => backend ?? localStorage;
  }

  async lire<T>(cle: string): Promise<T | undefined> {
    const brut = this.fournisseur().getItem(this.prefixe + cle);
    if (brut === null) return undefined;
    try {
      return JSON.parse(brut) as T;
    } catch {
      return undefined; // valeur corrompue : traitée comme absente
    }
  }
  async ecrire(cle: string, valeur: unknown): Promise<void> {
    try {
      this.fournisseur().setItem(this.prefixe + cle, JSON.stringify(valeur));
    } catch (e) {
      throw new ErreurStockage(`Écriture impossible (${cle}) : ${String(e)}`);
    }
  }
  async supprimer(cle: string): Promise<void> {
    this.fournisseur().removeItem(this.prefixe + cle);
  }
  async cles(): Promise<string[]> {
    const b = this.fournisseur();
    const res: string[] = [];
    for (let i = 0; i < b.length; i++) {
      const k = b.key(i);
      if (k?.startsWith(this.prefixe)) res.push(k.slice(this.prefixe.length));
    }
    return res;
  }
  async vider(): Promise<void> {
    for (const k of await this.cles()) await this.supprimer(k);
  }
}
