/** Interface de stockage clé-valeur (JSON). Le moteur n'en dépend jamais. */
export interface Stockage {
  lire<T = unknown>(cle: string): Promise<T | undefined>;
  ecrire(cle: string, valeur: unknown): Promise<void>;
  supprimer(cle: string): Promise<void>;
  cles(): Promise<string[]>;
  vider(): Promise<void>;
}
