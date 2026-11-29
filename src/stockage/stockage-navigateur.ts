import type { Stockage } from './stockage';

/** Implémentation web de remplacement (localStorage). Remplacée par `store` de Tauri en phase 6. */
export class StockageNavigateur implements Stockage {
  constructor(
    private readonly prefixe = 'gigi:',
    private readonly backend: Pick<
      Storage,
      'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'
    > = localStorage,
  ) {}

  async lire<T>(cle: string): Promise<T | undefined> {
    const brut = this.backend.getItem(this.prefixe + cle);
    return brut === null ? undefined : (JSON.parse(brut) as T);
  }
  async ecrire(cle: string, valeur: unknown): Promise<void> {
    this.backend.setItem(this.prefixe + cle, JSON.stringify(valeur));
  }
  async supprimer(cle: string): Promise<void> {
    this.backend.removeItem(this.prefixe + cle);
  }
  async cles(): Promise<string[]> {
    const res: string[] = [];
    for (let i = 0; i < this.backend.length; i++) {
      const k = this.backend.key(i);
      if (k?.startsWith(this.prefixe)) res.push(k.slice(this.prefixe.length));
    }
    return res;
  }
  async vider(): Promise<void> {
    for (const k of await this.cles()) await this.supprimer(k);
  }
}
