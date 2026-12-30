# Synchronisation

Facultative et désactivée par défaut. Une fois connecté avec Google (Réglages > Synchronisation), le budget est aussi enregistré dans Firestore, à Paris (`europe-west9`).

## Fonctionnement

- L'appareil garde toujours le budget complet : l'appli marche sans réseau, et la bibliothèque Firebase n'est chargée que si la synchronisation sert.
- L'échange a lieu à l'ouverture, après chaque changement, au retour dans l'appli et au retour du réseau (`src/ui/app/sync.svelte.ts`).
- La copie en ligne est un seul document, `budgets/{uid}` : le budget en JSON, un numéro de révision et une date. Un appareil ne peut enregistrer que la révision suivante de celle qu'il a lue.
- Si deux appareils ont changé le budget chacun de leur côté, l'appli demande lequel garder (`src/sync/sync-core.ts`). Il n'y a pas de fusion.
- Ne sont pas synchronisés : le verrouillage, le rappel, le thème et les autres réglages de l'appareil.
- La synchronisation ne remplace pas la sauvegarde en fichier : une erreur se propage à tous les appareils.

## Accès

Seul le compte du propriétaire peut lire ou écrire (`firebase/firestore.rules`). Son adresse n'est pas dans le dépôt. Les identifiants du projet dans `src/sync/firebase.ts` sont publics par nature et ne donnent aucun accès.

## Déployer les règles et la connexion

```bash
echo 'GIGI_OWNER_EMAIL=vous@example.com' > .env.local   # ignoré par git
npx firebase-tools login
node scripts/deploy-firebase.mjs
```

Le domaine de l'appli doit figurer dans Firebase > Authentication > Settings > Authorized domains.
