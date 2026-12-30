# Serveur MCP : interroger son budget avec Muse ou Claude

> **Arrêté depuis le 30 décembre 2026.** Le serveur a été mis en ligne puis supprimé le jour même : Muse, pour qui il était surtout prévu, refuse de lire des données financières. Aucune connexion d'un assistant n'a été menée jusqu'au bout. Le code et ses tests restent ici.
>
> Pour le remettre en ligne :
>
> 1. vérifier que Firebase est au forfait Blaze et que les plafonds sont réglés (voir [Dépenses](#dépenses)) ;
> 2. remettre dans la page de confidentialité la section « Si vous connectez un assistant » (`account.privacy.assistant.*`, dans l'historique de `src/ui/screens/account/messages.ts` et `Privacy.svelte`) ;
> 3. lancer `node scripts/deploy-firebase.mjs mcp`.
>
> Pour l'arrêter : `npx firebase-tools functions:delete mcp --region europe-west9 --project gigi-budget-7k3m`.

Le serveur (`mcp/`) laisse Muse (Meta) ou Claude (Anthropic) **lire** le budget enregistré en ligne par la [synchronisation](SYNC.md). Il ne peut rien modifier.

Adresse à donner à l'assistant, une fois le serveur en ligne : `https://gigi-budget-7k3m.web.app/mcp`

## Outils

| Outil               | Réponse                                                       |
| ------------------- | ------------------------------------------------------------- |
| `get_overview`      | reste à vivre, dernier solde, prochain salaire, mois suivants |
| `get_months`        | tableau des mois, ligne par ligne                             |
| `list_items`        | charges, épargne et revenus prévus                            |
| `list_operations`   | opérations prévues entre deux dates                           |
| `list_balances`     | soldes saisis                                                 |
| `simulate_purchase` | « Puis-je me le permettre ? », rien n'est enregistré          |

Les chiffres viennent des mêmes fonctions que les écrans de l'appli (`mcp/reports.ts`).

## Fonctionnement

- Une Cloud Function à Paris (`mcp/function.ts`), derrière Firebase Hosting qui lui donne son adresse et sert la page d'autorisation (`mcp/consent/`).
- `mcp/app.ts` répond à toutes les demandes. Il ne garde rien en mémoire entre deux demandes et n'ouvre pas de flux.

## Accès

- L'assistant se connecte en OAuth 2.1 avec PKCE (`mcp/oauth.ts`). L'utilisateur s'identifie avec Google sur la page d'autorisation, et seuls les comptes de `GIGI_ALLOWED_EMAILS` sont admis.
- Seuls Muse et Claude peuvent demander une connexion (`mcp/clients.ts`). Ils se présentent par un document publié à leur adresse. Muse peut aussi s'enregistrer (`/register`) : il reçoit toujours l'identifiant `muse`, rien n'est stocké.
- Un jeton d'accès dure une heure pour Claude, 30 jours pour Muse, qui ne le renouvellerait pas toujours. Une connexion inutilisée pendant 60 jours s'arrête. Un ancien jeton de renouvellement qui réapparaît coupe la connexion.
- Le compte est vérifié à chaque demande : le supprimer dans l'appli coupe l'accès de l'assistant aussitôt.
- Firestore ne garde que des empreintes des jetons, dans des collections fermées à l'appli (`mcpCodes`, `mcpGrants`, `mcpUsage`), et efface ce qui a expiré.
- App Check ne s'applique pas ici : il reconnaît l'appli, et l'assistant n'est pas l'appli.

## Dépenses

Cloud Functions demande le forfait Blaze, avec une carte. Les limites :

- 2 instances au plus, aucune gardée allumée, 30 secondes par demande (`mcp/function.ts`) ;
- 500 demandes par jour et par compte (`mcp/config.ts`) ;
- un plafond mensuel sur Cloud Functions et une alerte de budget, à régler dans la console. Le plafond ne couvre pas Firestore.

## Essayer en local

```bash
npm run mcp:local     # http://localhost:4190/mcp, avec un budget inventé
claude mcp add --transport http gigi-local http://localhost:4190/mcp
```

Puis `/mcp` dans Claude Code pour se connecter. La connexion Google est la vraie ; `localhost` doit figurer dans les domaines autorisés de Firebase Authentication. Les budgets en ligne ne sont jamais lus.

## Déployer

```bash
node scripts/deploy-firebase.mjs mcp
```

À refaire quand le format du budget (`CURRENT_SCHEMA_VERSION`) ou les calculs (`src/engine`) changent : le serveur embarque sa propre copie du moteur.
