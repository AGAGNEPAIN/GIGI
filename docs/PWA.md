# GIGI en appli installable (PWA)

GIGI est un site statique : le dossier `dist/` produit par `npm run build` suffit. Une fois ouvert en HTTPS sur un téléphone, on peut l'installer sur l'écran d'accueil (Android avec Chrome, iOS avec Safari). Il fonctionne ensuite hors ligne et garde ses données sur l'appareil, rien n'est envoyé.

## 1. Construire

```bash
npm ci
npm run build        # écrit dist/, y compris sw.js (service worker) et les icônes
```

`dist/` ne dépend d'aucun serveur : tous les chemins sont relatifs (`base: './'`).

## 2. Héberger le dossier `dist/`

Exigences communes :

- **HTTPS obligatoire** (sauf `localhost`). Sans HTTPS, ni le service worker ni l'installation ne fonctionnent, et iOS refuse l'installation « appli ».
- **Barre finale quand l'appli est dans un sous-dossier.** Les chemins sont relatifs à l'adresse de la page : `https://exemple.fr/gigi/` fonctionne, `https://exemple.fr/gigi` (sans `/`) enregistrerait le service worker à la racine du site et l'appli ne serait pas installable. Donnez toujours l'adresse avec la barre finale, et c'est elle qu'il faut ajouter à l'écran d'accueil.
- Aucune règle de redirection n'est nécessaire (les écrans sont des routes `#/...`).
- Après une mise en ligne, les appareils déjà installés voient la bannière « Une nouvelle version est disponible » à leur prochaine ouverture et touchent « Recharger ».

### GitHub Pages

1. Dans le dépôt GitHub : **Settings > Pages**, source **GitHub Actions** (ou une branche `gh-pages`).
2. Avec GitHub Actions, un workflow minimal (`.github/workflows/pages.yml`) : `actions/checkout`, `actions/setup-node` (Node 22), `npm ci`, `npm run build`, `actions/upload-pages-artifact` avec `path: dist`, puis `actions/deploy-pages`.
3. L'adresse est `https://<utilisateur>.github.io/<depot>/`. GitHub ajoute la barre finale tout seul si vous tapez `.../<depot>`. Gardez-la dans vos signets.
4. Sans domaine personnalisé, l'appli est dans un **sous-dossier** : c'est le cas géré (chemins relatifs).

### Netlify

1. **Add new site > Import an existing project** (ou glissez-déposez le dossier `dist/` dans **Deploys**).
2. Build command : `npm run build`. Publish directory : `dist`. Variable `NODE_VERSION=22` si besoin.
3. L'appli est servie à la **racine** de `https://<nom>.netlify.app/` : rien d'autre à faire.

### Cloudflare Pages

1. **Workers & Pages > Create > Pages > Connect to Git**.
2. Framework preset : aucun. Build command : `npm run build`. Build output directory : `dist`. Variable `NODE_VERSION=22`.
3. L'appli est servie à la racine de `https://<projet>.pages.dev/`. Pour un sous-dossier, publiez `dist/` dans un dossier d'un autre site et utilisez l'adresse avec la barre finale.

Pour vérifier un hébergement : ouvrez les outils de développement de Chrome > **Application > Manifest** (aucune erreur, icônes visibles, bouton « Installability ») et **Service Workers** (statut « activated »).

## 3. Tester sur un téléphone, en local, en HTTPS

Le téléphone et l'ordinateur doivent être sur le même réseau Wi-Fi.

### Option A : mkcert (recommandé, rien ne sort du réseau local)

1. Installez [mkcert](https://github.com/FiloSottile/mkcert) sur l'ordinateur (`brew install mkcert` sur macOS), puis, **une seule fois** : `mkcert -install`.
2. Trouvez l'adresse de l'ordinateur sur le réseau (par exemple `192.168.1.20`) et créez le certificat :

   ```bash
   mkcert -key-file gigi-key.pem -cert-file gigi-cert.pem 192.168.1.20 localhost
   ```

   Ne committez jamais ces fichiers (ils ne servent qu'à votre machine).

3. Construisez et servez `dist/` en HTTPS. Le certificat est passé par deux variables d'environnement :

   ```bash
   npm run build
   HTTPS_CERT=gigi-cert.pem HTTPS_KEY=gigi-key.pem PREVIEW_PORT=4173 npm run preview:https
   ```

   `npm run preview:lan` fait la même chose en HTTP simple, ouvert au réseau (`vite preview --host`, port `PREVIEW_PORT`, 4173 par défaut) : utile pour regarder l'appli, pas pour l'installer.

4. Installez l'**autorité de certification** de mkcert sur le téléphone (sinon le navigateur affiche une alerte). Son fichier : `mkcert -CAROOT` donne le dossier, le fichier est `rootCA.pem`.
   - **iOS** : envoyez `rootCA.pem` à l'iPhone (AirDrop ou courriel), ouvrez-le, **Réglages > Profil téléchargé > Installer**. Puis **Réglages > Général > Informations > Réglages des certificats de confiance** et activez la confiance complète pour « mkcert ».
   - **Android** : copiez `rootCA.pem` sur le téléphone, puis **Paramètres > Sécurité (et confidentialité) > Plus de paramètres > Chiffrement et identifiants > Installer un certificat > Certificat d'autorité de certification**. Les menus varient selon le fabricant. Chrome fait confiance aux autorités ajoutées par l'utilisateur.
5. Sur le téléphone, ouvrez `https://192.168.1.20:4173/`.

Retirez l'autorité du téléphone quand vous avez fini (elle permettrait à quiconque possède votre `rootCA-key.pem` de se faire passer pour n'importe quel site).

### Astuce Android sans certificat

Avec un câble USB et le débogage USB activé : `adb reverse tcp:4173 tcp:4173` puis, sur le téléphone, ouvrez `http://localhost:4173/`. `localhost` est considéré comme sécurisé par Chrome : service worker et installation fonctionnent sans HTTPS ni autorité à installer.

### Option B : un tunnel (ngrok, Cloudflare Tunnel, etc.)

Un tunnel donne une adresse HTTPS publique valide, sans installer d'autorité : `ngrok http 4173` (ou l'équivalent) pendant que `npm run preview:lan` tourne.

**Attention à la confidentialité** : le tunnel expose votre version de développement à **tout Internet** tant qu'il est ouvert, à quiconque connaît l'adresse. N'y mettez jamais de vraies données de budget, fermez-le dès que le test est fini, et ne partagez pas l'adresse. Le service du tunnel voit aussi le trafic (ici : les fichiers de l'appli, jamais vos données, qui restent sur le téléphone).

## 4. Installer l'appli

**Android (Chrome)** : ouvrez l'adresse HTTPS. Chrome propose l'installation après quelques secondes, ou via le menu ⋮ > **Installer l'application**. Dans l'appli, une invitation « Installez GIGI » s'affiche sur l'accueil, le tableau, Simuler et l'écran de bienvenue dès que Chrome juge l'appli installable ; sur un téléphone dont le navigateur ne propose rien, elle explique après 3 s comment faire à la main (un refus est retenu 30 jours) ; **Réglages > Installer l'appli** déclenche la même fenêtre. L'icône apparaît dans le tiroir d'applications ; un appui long sur l'icône propose les raccourcis **Tableau** et **Simuler**.

**iOS (Safari)** : ouvrez l'adresse HTTPS dans Safari (depuis iOS 16.4, les autres navigateurs proposent aussi Partager > Sur l'écran d'accueil). Touchez **Partager** (le carré avec une flèche), puis **Sur l'écran d'accueil**, puis **Ajouter**. Il n'y a pas d'invite automatique sur iOS : la carte « Installer l'appli » des Réglages affiche ces étapes.

Une fois installée, la carte « Installer l'appli » disparaît (l'appli tourne en mode autonome).

**Mises à jour** : à chaque nouvelle mise en ligne, l'appli installée affiche « Une nouvelle version est disponible » avec le bouton **Recharger**. Rien n'est remplacé sans ce geste, pour ne pas interrompre une saisie.

## 5. Ce que le web ne permet pas (limites des PWA)

### iOS (Safari, appli ajoutée à l'écran d'accueil)

- **Pas de notifications programmées à date fixe** : le rappel mensuel ne peut pas être planifié par l'appli (il faudrait un serveur de notifications push et l'appli installée). C'est la raison pour laquelle l'application native (Tauri) reste prévue.
- **Effacement des données** : Safari peut effacer les données d'un site utilisé dans un onglet après environ 7 jours sans visite. Une appli ajoutée à l'écran d'accueil est exemptée de cette règle, mais ses données restent supprimées si on supprime l'icône. Le stockage de l'appli installée est séparé de celui de Safari : un budget saisi dans Safari ne se retrouve pas dans l'appli installée (exportez puis restaurez une sauvegarde).
- **Pas de biométrie hors WebAuthn** : le verrouillage se fait par code et, si l'appareil le permet, par une clé d'accès WebAuthn (Face ID / Touch ID via le navigateur). Pas d'accès direct à la biométrie du système.
- **Partage et export** : l'export passe par la feuille de partage (Enregistrer dans Fichiers, AirDrop, Messages...). Certaines versions d'iOS ouvrent le fichier dans un onglet au lieu de le télécharger.
- Pas d'invite d'installation personnalisable.

### Android (Chrome)

- **Pas de notifications programmées fiables** sans serveur de notifications push : même limite que sur iOS pour le rappel mensuel.
- **Effacement des données** : Chrome peut effacer les données d'un site en cas de manque de place, sauf si le stockage est « persistant ». GIGI le demande une fois après l'enregistrement du budget ; Chrome l'accorde en général à une appli installée ou très utilisée. Si la demande est refusée et que l'appli n'est pas installée, l'appli affiche un rappel dans la section Sauvegarde : exportez régulièrement.
- **Biométrie** : uniquement via WebAuthn (empreinte, visage, verrouillage d'écran), pas d'accès direct au capteur.
- **Partage et export** : l'export utilise la feuille de partage du système quand le navigateur la propose, sinon un téléchargement dans le dossier Téléchargements.

### Partout

- Vider « les données du site » dans le navigateur ou désinstaller l'appli **efface le budget**. La sauvegarde exportée est la seule copie qui survit.
- Pas de synchronisation entre appareils.
- Aucune permission n'est nécessaire hors ligne : l'appli n'émet aucune requête réseau, hormis le chargement de ses propres fichiers et la vérification de nouvelle version.

## 6. Régénérer les icônes

Les icônes PNG (192, 512, maskable 512, `apple-touch-icon` 180, favicon 32) viennent de `public/icon.svg` :

```bash
npm run icons
```

Le script utilise le Chromium de Playwright (déjà installé pour les tests) ; commitez les fichiers PNG modifiés dans `public/`.
