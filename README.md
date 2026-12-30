<div align="center">

<img src="docs/screenshots/accueil-light.png" alt="GIGI, écran d'accueil" width="260" />

# GIGI

**Savoir si l'on peut se le permettre, avant de le dépenser.**

GIGI est une appli de budget personnel qui part de votre dernier solde réel, retire les charges et l'épargne à venir, et donne un chiffre central : _combien me reste-t-il pour vivre jusqu'au prochain salaire ?_

[![Svelte](https://img.shields.io/badge/Svelte-5-FF3E00?logo=svelte&logoColor=white)](https://svelte.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8)](docs/PWA.md)

</div>

---

**Essayer l'appli : <https://agagnepain.github.io/GIGI/>**

## Pourquoi GIGI

La plupart des applis de budget vous disent ce que vous avez dépensé. GIGI vous dit ce qui _va_ se passer : une facture qui tombe le 5, un salaire le 28, l'épargne du mois, et ce qui vous reste pour vivre entre les deux.

Pas de rapprochement bancaire, pas de catégorisation fine des achats, pas d'estimation de vos dépenses du quotidien : elles changent trop d'un mois à l'autre. Vous saisissez peu, vous recalez de temps en temps, et l'appli fait le reste.

## Captures d'écran

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/accueil-light.png" width="240" alt="Accueil, thème clair" /><br /><sub><b>Accueil</b> : ce qu'il reste pour vivre, et ce qui va tomber</sub></td>
    <td align="center"><img src="docs/screenshots/accueil-dark.png" width="240" alt="Accueil, thème sombre" /><br /><sub><b>Thème sombre</b> : suit le réglage du système</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/simuler-light.png" width="240" alt="Simuler un achat" /><br /><sub><b>« Puis-je me le permettre ? »</b> : simuler un achat avant de l'acheter</sub></td>
    <td align="center"><img src="docs/screenshots/mois-dark.png" width="240" alt="Détail d'un mois à risque" /><br /><sub><b>Mois à risque</b> : ce qui manque, et pourquoi</sub></td>
  </tr>
</table>

## Fonctionnalités

- **Reste pour vivre** : le dernier solde, plus les revenus attendus, moins les charges et l'épargne prévues d'ici au prochain salaire ; les prochaines opérations sont listées juste dessous, et le détail est à un geste.
- **Les mois suivants** : ce que laisse un mois habituel, et le mois le plus serré des douze prochains.
- **Points de contrôle** : saisissez le solde réel quand vous voulez. Tout ce qui en dépend est recalculé, jamais figé. Si un prélèvement ou un salaire prévu ces derniers jours n'est pas encore passé, GIGI le demande et en tient compte.
- **Salaire sans jour fixe** : donnez une fourchette (« entre le 27 et le 31 »). GIGI compte sur la date la plus tardive, vous dites quand il arrive, et les charges que vous payez avec lui suivent. En retard, il n'est pas compté.
- **« Puis-je me le permettre ? »** : simulez un achat unique, mensuel ou étalé, et voyez tout de suite ce qu'il vous resterait ; si ça ne passe pas, GIGI propose le nombre de mensualités ou la date la plus proche où ça passe.
- **Mois à risque** : repérez les mois où les revenus ne couvrent pas les charges et l'épargne, avant qu'ils n'arrivent.
- **Postes et récurrences** : charges fixes ou ponctuelles, et épargne avec objectif.
- **Démarrage rapide** : un parcours court : le solde, les revenus, les charges fixes, et c'est prêt.
- **Vos données restent chez vous** : stockage local, aucune donnée envoyée par défaut, sauvegarde et restauration en un fichier.
- **Synchronisation (facultative)** : le même budget sur plusieurs appareils, avec un compte Google (réservée pour le moment à quelques comptes). Voir [`docs/SYNC.md`](docs/SYNC.md).
- **Muse ou Claude (facultatif)** : un serveur MCP en lecture seule pour poser des questions sur son budget synchronisé. Voir [`docs/MCP.md`](docs/MCP.md).
- **Import** de votre tableau existant (CSV ou Excel), avec analyse des anomalies avant import.
- **Verrouillage** par code à 4 chiffres ou biométrie (WebAuthn).
- **Installable et hors ligne** : une PWA qui fonctionne sans réseau sur Android et iOS.
- **Une appli qui répond** : sons doux synthétisés (un timbre boisé, pas de fichiers), vibrations, animations et confettis après chaque action ; tout se coupe dans Réglages, et le mouvement suit le réglage « réduire les animations » du téléphone.
- **Thème clair et sombre**, accessible au clavier, avec tests d'accessibilité automatisés.

## Principes

- **Un chiffre central.** Pas de tableaux de bord à lire.
- **Peu de saisies.** Les dépenses du quotidien ne sont ni comptées une à une, ni estimées : mettez votre solde à jour, le chiffre suit.
- **Le calcul est auditable.** Le moteur (`src/engine`) est pur, sans interface, et couvert par des tests de propriétés.
- **Rien n'est codé en dur pour une personne.** Les données de démonstration sont fictives et ne servent qu'aux tests et aux captures.

## Stack

| Domaine          | Choix                                                                 |
| ---------------- | --------------------------------------------------------------------- |
| Interface        | Svelte 5 + TypeScript, Vite 8                                         |
| Calcul monétaire | dinero.js (montants en centimes, jamais en flottants)                 |
| Import / export  | read-excel-file, write-excel-file                                     |
| Polices          | Space Grotesk et Inter (auto-hébergées)                               |
| Tests            | Vitest (unitaires, propriétés avec fast-check), Playwright (e2e, axe) |
| Qualité          | ESLint, Prettier, svelte-check                                        |

## Démarrer

Prérequis : Node.js 22.12 ou plus récent.

```bash
git clone https://github.com/AGAGNEPAIN/GIGI.git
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
| `npm test`            | Lint, format, types, tous les tests               |

## Installer sur un téléphone

GIGI est un site statique. Ouvrez <https://agagnepain.github.io/GIGI/> sur votre téléphone (chaque mise à jour de `main` y est publiée), puis ajoutez-la à l'écran d'accueil (Chrome sur Android, Safari sur iOS). Le détail est dans [`docs/PWA.md`](docs/PWA.md).

## Structure

```
src/
├── engine/      moteur de trésorerie (pur, sans interface)
├── storage/     stockage local et schéma des données
├── import-export/  analyse et import des tableaux, sauvegarde
├── device/      verrouillage (code, biométrie), export et choix de fichiers
├── ui/          écrans, composants, thème et textes en français
└── design/      jetons de design (couleurs, espacements, typographie)
```

Le code, les fichiers et les tests sont en anglais ; seuls les textes affichés sont en français.

## Statut

Version web complète, testée, installable en PWA. Restent à faire : des vérifications sur davantage d'appareils réels.
