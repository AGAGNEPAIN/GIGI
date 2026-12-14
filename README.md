<div align="center">

<img src="docs/screenshots/accueil-light.png" alt="GIGI, écran d'accueil" width="260" />

# GIGI

**Savoir si l'on peut se le permettre, avant de le dépenser.**

GIGI est une appli de budget personnel qui projette votre trésorerie mois après mois, à partir de votre dernier solde réel. Un chiffre central : _combien me restera-t-il, et quel sera mon point le plus bas ?_

[![Svelte](https://img.shields.io/badge/Svelte-5-FF3E00?logo=svelte&logoColor=white)](https://svelte.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8)](docs/PWA.md)

</div>

---

## Pourquoi GIGI

La plupart des applis de budget vous disent ce que vous avez dépensé. GIGI vous dit ce qui _va_ se passer : une facture qui tombe le 5, un salaire le 28, vos dépenses courantes estimées sur le dernier mois, et le solde qui en résulte jour après jour.

Pas de rapprochement bancaire, pas de catégorisation fine des achats, pas de compte à tenir. Vous saisissez peu, vous recalez de temps en temps, et l'appli fait le reste.

## Captures d'écran

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/accueil-light.png" width="240" alt="Accueil, thème clair" /><br /><sub><b>Accueil</b> : le reste à vivre et le point le plus bas</sub></td>
    <td align="center"><img src="docs/screenshots/accueil-dark.png" width="240" alt="Accueil, thème sombre" /><br /><sub><b>Thème sombre</b> : suit le réglage du système</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/simuler-light.png" width="240" alt="Simuler un achat" /><br /><sub><b>« Puis-je me le permettre ? »</b> : simuler un achat avant de l'acheter</sub></td>
    <td align="center"><img src="docs/screenshots/courbe-dark.png" width="240" alt="Courbe de trésorerie" /><br /><sub><b>Courbe de trésorerie</b> : 12, 24 ou 36 mois, sous zéro en évidence</sub></td>
  </tr>
</table>

## Fonctionnalités

- **Trésorerie en cascade** : chaque poste (revenus, charges, prêts, épargne) tombe à sa date ; le solde se projette jour après jour.
- **Points de contrôle** : saisissez le solde réel quand vous voulez. Tout ce qui en dépend est recalculé, jamais figé.
- **« Puis-je me le permettre ? »** : simulez un achat unique, mensuel ou étalé, et voyez tout de suite s'il passe sous zéro ; si ça ne passe pas, GIGI propose le nombre de mensualités ou la date la plus proche où ça passe.
- **Mois à risque** : repérez les mois où le solde devient négatif, avant qu'ils n'arrivent. Sur la courbe (12, 24 ou 36 mois), posez le doigt ou glissez pour lire la date et le solde prévu de chaque jour.
- **Vie courante** : une enveloppe mensuelle pour les dépenses non suivies ; à la clôture d'un mois, le résultat (dépensé sur enveloppe) est figé.
- **Postes et récurrences** : fixes, ponctuels, variables (courses, essence) et épargne avec objectif.
- **Démarrage rapide** : un parcours d'onboarding court, qui estime les dépenses non suivies à partir d'un seul mois de recul.
- **Vos données restent chez vous** : stockage local, aucune donnée envoyée, sauvegarde et restauration en un fichier, partageable depuis la feuille de partage du téléphone quand elle existe.
- **Import** de votre tableau existant (CSV ou Excel), avec analyse des anomalies avant import.
- **Verrouillage** par code à 4 chiffres ou biométrie (WebAuthn).
- **Installable et hors ligne** : une PWA qui fonctionne sans réseau sur Android et iOS.
- **Une appli qui répond** : sons synthétisés (une gamme, pas de fichiers), vibrations, animations et confettis après chaque action ; tout se coupe dans Réglages, et le mouvement suit le réglage « réduire les animations » du téléphone.
- **Thème clair et sombre**, accessible au clavier, avec tests d'accessibilité automatisés.

## Principes

- **Un chiffre central.** Pas de tableaux de bord à lire.
- **Peu de saisies.** Les dépenses non suivies sont estimées, pas comptées une à une.
- **Le calcul est auditable.** Le moteur (`src/engine`) est pur, sans interface, et couvert par des tests de propriétés.
- **Rien n'est codé en dur pour une personne.** Les données de démonstration sont fictives et ne servent qu'aux tests et aux captures.

## Stack

| Domaine          | Choix                                                                          |
| ---------------- | ------------------------------------------------------------------------------ |
| Interface        | Svelte 5 + TypeScript, Vite 8                                                  |
| Calcul monétaire | dinero.js (montants en centimes, jamais en flottants)                          |
| Import / export  | read-excel-file, write-excel-file                                              |
| Polices          | Space Grotesk et Inter (auto-hébergées)                                        |
| Tests            | Vitest (unitaires, propriétés avec fast-check), Playwright (e2e, visuels, axe) |
| Qualité          | ESLint, Prettier, svelte-check                                                 |

## Démarrer

Prérequis : Node.js 20 ou plus récent.

```bash
git clone git@github.com:AGAGNEPAIN/GIGI.git
cd GIGI
npm ci
npm run dev        # http://localhost:5173
```

Pour ouvrir l'appli avec un budget de démonstration déjà chargé :

```
http://localhost:5173/?seed=fiction&today=2026-11-28#/home
```

### Commandes utiles

| Commande              | Effet                                             |
| --------------------- | ------------------------------------------------- |
| `npm run dev`         | Serveur de développement                          |
| `npm run build`       | Build de production dans `dist/`                  |
| `npm run preview:lan` | Prévisualisation accessible sur le réseau local   |
| `npm run test:unit`   | Tests unitaires du moteur et de l'import / export |
| `npm run test:e2e`    | Parcours complets dans un navigateur              |
| `npm run test:visual` | Comparaison des écrans avec les maquettes         |
| `npm test`            | Lint, format, types, tous les tests               |

## Installer sur un téléphone

GIGI est un site statique. Une fois `dist/` hébergé en HTTPS, ouvrez-le sur votre téléphone puis ajoutez-le à l'écran d'accueil (Chrome sur Android, Safari sur iOS). Le détail est dans [`docs/PWA.md`](docs/PWA.md).

## Structure

```
src/
├── engine/      moteur de trésorerie (pur, sans interface)
├── storage/     stockage local et schéma des données
├── import-export/  analyse et import des tableaux, sauvegarde
├── tauri/       verrouillage et adaptateurs natifs (Tauri reporté)
├── ui/          écrans, composants, thème et textes en français
└── design/      jetons de design (couleurs, espacements, typographie)
```

Le code, les fichiers et les tests sont en anglais ; seuls les textes affichés sont en français.

## Statut

Version web complète, testée, installable en PWA. Restent à faire : une version native (Tauri 2, Android et iOS) et des vérifications sur appareils réels. Le suivi détaillé est dans [`PLAN.md`](PLAN.md) et [`HANDOFF.md`](HANDOFF.md).
