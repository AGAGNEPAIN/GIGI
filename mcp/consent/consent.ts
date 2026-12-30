import { FirebaseError, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserPopupRedirectResolver,
  deleteUser,
  inMemoryPersistence,
  initializeAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { FIREBASE_CONFIG } from '../../src/sync/firebase-config';

/** The approval page: signs in with Google, then sends the proof to the server, which answers where to go next. */

const button = document.querySelector<HTMLButtonElement>('#approve')!;
const problem = document.querySelector<HTMLElement>('#problem')!;

const MESSAGES: Record<string, string> = {
  account:
    'Ce compte Google n’a pas accès à GIGI. Choisissez celui que vous utilisez dans l’appli.',
  'sign-in': 'La connexion a expiré. Recommencez.',
  blocked: 'Votre navigateur a bloqué la fenêtre de Google. Autorisez-la, puis recommencez.',
  other: 'La connexion n’a pas abouti. Vérifiez votre réseau, puis recommencez.',
};

function say(kind: string): void {
  problem.textContent = MESSAGES[kind] ?? MESSAGES['other']!;
  problem.hidden = false;
}

// Nothing is remembered: each approval asks Google who the user is.
const auth = initializeAuth(initializeApp(FIREBASE_CONFIG), {
  persistence: inMemoryPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
});

async function approve(): Promise<void> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const { user } = await signInWithPopup(auth, provider);
  const answer = await fetch('/authorize', {
    method: 'POST',
    body: new URLSearchParams({
      request: location.search.slice(1),
      id_token: await user.getIdToken(),
    }),
  });
  const result = (await answer.json()) as { redirect?: string; refused?: string };
  if (result.redirect) {
    await signOut(auth);
    location.assign(result.redirect);
    return;
  }
  // A refused account that this very sign-in created is not kept.
  const { creationTime, lastSignInTime } = user.metadata;
  if (result.refused === 'account' && creationTime === lastSignInTime) await deleteUser(user);
  else await signOut(auth);
  say(result.refused ?? 'other');
}

button.addEventListener('click', async () => {
  button.disabled = true;
  problem.hidden = true;
  try {
    await approve();
  } catch (e) {
    const code = e instanceof FirebaseError ? e.code : '';
    if (code === 'auth/popup-blocked') say('blocked');
    else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request')
      say('other');
  }
  button.disabled = false;
});

await auth.authStateReady();
button.disabled = false;
