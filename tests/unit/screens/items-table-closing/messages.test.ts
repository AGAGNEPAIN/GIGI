import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { expandMessage } from '../../../../src/ui/i18n/index.svelte';
import { itemsTableClosingFr } from '../../../../src/ui/screens/items-table-closing/messages';

const DIR = 'src/ui/screens/items-table-closing';
const sources = readdirSync(DIR)
  .filter((f) => /\.(svelte|ts)$/.test(f) && f !== 'messages.ts')
  .map((f) => readFileSync(join(DIR, f), 'utf8'));
const PREFIX = 'itemsTableClosing.';

describe('messages of the items, table and closing screens', () => {
  const keys = Object.keys(itemsTableClosingFr);

  it('prefixes every key with the group name', () => {
    expect(keys.every((k) => k.startsWith(PREFIX))).toBe(true);
  });

  it('defines every static key used by the screens', () => {
    const used = new Set<string>();
    for (const src of sources) for (const m of src.matchAll(/\bmt\(\s*'([^']+)'/g)) used.add(m[1]!);
    for (const k of used) expect(keys, k).toContain(PREFIX + k);
    expect(used.size).toBeGreaterThan(60);
  });

  it('defines the keys built from a type, a status, a block or a periodicity', () => {
    const dynamic = [
      ...['recurring', 'one-off', 'variable', 'savings'].flatMap((t) => [
        `type.${t}`,
        `type.${t}.hint`,
      ]),
      ...['planned', 'actual', 'closed'].map((s) => `table.status.${s}`),
      ...['fixed', 'variable', 'income'].map((b) => `table.block.${b}`),
      ...['monthly', 'quarterly', 'yearly', 'every-n-months', 'one-off'].map(
        (p) => `form.periodicity.${p}`,
      ),
      ...['opening', 'income', 'fixed', 'variable', 'savings', 'untracked', 'final'].map(
        (r) => `closing.${r}`,
      ),
    ];
    for (const k of dynamic) expect(keys, k).toContain(PREFIX + k);
  });

  it('has an error message for every validation key', () => {
    const modelKeys = [
      ...readFileSync(join(DIR, 'item-form-model.ts'), 'utf8').matchAll(/'(error\.[A-Za-z]+)'/g),
    ].map((m) => m[1]!);
    for (const k of new Set(modelKeys)) expect(keys, k).toContain(PREFIX + k);
  });

  it('uses the texts of the mockups', () => {
    const wanted = [
      'Tableau',
      'Clôturer',
      'Prélèvements',
      'Dépenses courantes',
      'Revenus',
      '− Total des dépenses',
      '= Solde en fin de mois',
      'Non suivies',
      'estimation',
      'En cours',
      'Prévu',
      'Mois clôturé',
      'Annuler',
      'Nouveau poste',
      "De quoi s'agit-il ?",
      'Loyer, salaire, abonnement : revient à date fixe',
      'Une seule fois : cadeau, réparation, billet',
      'Courses, carburant : un budget par mois',
      'Mettre de côté chaque mois pour un projet',
      'Modifier un poste',
      'Libellé',
      'Catégorie',
      'Type de poste',
      'Montant',
      'Budget par mois',
      'Périodicité',
      'Mensuelle',
      'Une fois',
      'Jour du mois',
      'Début',
      'Fin',
      'Sans fin',
      'Date',
      'Charge partagée',
      'Ma part',
      'par mois pour vous',
      'Historique des montants',
      'Enregistrer',
      'Ajouter ce poste',
      'Réel du mois dernier',
      'Objectif (facultatif)',
      "Progression de l'épargne",
      'GIGI compte ce budget chaque mois, réparti sur toute la période. Vos dépenses réelles le remplacent à la clôture du mois.',
      'Mois terminé',
      'Comparez le prévu et le réel.',
      'Solde d’ouverture',
      'Solde final',
      'par jour de dépenses non suivies ce mois-ci.',
      'Une fois clôturé, le mois ne sera plus recalculé, même si vous modifiez un solde.',
      'Plus tard',
      'Les montants réels ont remplacé les prévus. Ce mois ne sera plus recalculé.',
      'Dépenses non suivies',
      'Écart avec le prévu',
      'Retour au tableau',
      'Annuler la clôture',
    ];
    const values = new Set(Object.values(itemsTableClosingFr));
    for (const text of wanted) expect(values.has(text), text).toBe(true);
  });

  it('keeps placeholders intact in the pseudo-locale', () => {
    for (const text of Object.values(itemsTableClosingFr)) {
      const params = text.match(/\{\w+\}/g) ?? [];
      const longer = expandMessage(text);
      for (const p of params) expect(longer).toContain(p);
      expect(longer.length).toBeGreaterThanOrEqual(text.length);
    }
  });
});
