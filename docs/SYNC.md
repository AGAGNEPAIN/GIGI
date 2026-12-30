# Synchronisation

L'appli s'ouvre sur « Se connecter avec Google » ; « Continuer sans compte » garde tout sur l'appareil. Une fois connecté, le budget est aussi enregistré dans Firestore, à Paris (`europe-west9`).

## Fonctionnement

- L'appareil garde toujours le budget complet : l'appli marche sans réseau, et la bibliothèque Firebase n'est chargée que si la synchronisation sert.
- L'échange a lieu à l'ouverture, après chaque changement, au retour dans l'appli et au retour du réseau (`src/ui/app/sync.svelte.ts`).
- La copie en ligne est un seul document, `budgets/{uid}` : le budget en JSON, un numéro de révision et une date. Un appareil ne peut enregistrer que la révision suivante de celle qu'il a lue.
- Si deux appareils ont changé le budget chacun de leur côté, l'appli demande lequel garder (`src/sync/sync-core.ts`). Il n'y a pas de fusion.
- Si un autre compte sans budget en ligne se connecte sur un appareil déjà synchronisé, l'appli demande avant d'y envoyer le budget.
- Le code de verrouillage ne protège pas la copie en ligne : qui peut utiliser le compte Google peut retrouver le budget sans ce code.
- Ne sont pas synchronisés : le verrouillage, le rappel, le thème et les autres réglages de l'appareil.
- La synchronisation ne remplace pas la sauvegarde en fichier : une erreur se propage à tous les appareils.

## Déconnexion et suppression

- **Se déconnecter** envoie les derniers changements, puis retire le budget de l'appareil. Sans réseau, rien n'est retiré.
- **Supprimer mon compte** efface la copie en ligne et le compte Firebase ; le budget de l'appareil reste.
- Un compte refusé est effacé de Firebase aussitôt, si cette connexion vient de le créer.

## Accès

Chaque compte n'accède qu'à son propre budget, et seuls les comptes d'une liste sont admis (`firebase/firestore.rules`). Leurs adresses ne sont pas dans le dépôt. Les identifiants du projet dans `src/sync/firebase.ts` sont publics par nature et ne donnent aucun accès.

## App Check

Chaque demande porte une preuve qu'elle vient de l'appli, obtenue avec reCAPTCHA Enterprise et valable un jour. La clé, publique, n'accepte que l'adresse du site. Si reCAPTCHA ne répond pas, la demande part quand même : Firestore ne l'accepte alors que tant que le blocage n'est pas activé.

En local, `npm run dev` utilise un jeton secret, `VITE_APPCHECK_DEBUG_TOKEN` dans `.env.local`. Il n'entre dans aucun build. Pour en créer un :

```bash
npx firebase-tools appcheck:debugtokens:create --app <appId> --no-save-local
```

Le blocage des demandes sans preuve s'active à part, après avoir vérifié dans Firebase > App Check que celles de l'appli sont bien reconnues :

```bash
npx firebase-tools appcheck:services:set firestore enforced
```

App Check ne remplace pas les règles d'accès, et ne protège que les demandes de l'appli à Firebase.

## Déployer les règles et la connexion

```bash
# .env.local, ignoré par git :
#   GIGI_OWNER_EMAIL=vous@example.com                       (contact affiché par Google)
#   GIGI_ALLOWED_EMAILS=vous@example.com,autre@example.com  (comptes admis)
npx firebase-tools login
node scripts/deploy-firebase.mjs
```

Le domaine de l'appli doit figurer dans Firebase > Authentication > Settings > Authorized domains.
