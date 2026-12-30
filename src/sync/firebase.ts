import { FirebaseError, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  deleteUser,
  indexedDBLocalPersistence,
  initializeAuth,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { deleteDoc, doc, getDoc, getFirestore, runTransaction } from 'firebase/firestore/lite';
import { CloudError, type Account, type Cloud, type RemoteDocument } from './types';

/** Public identifiers of the project: they give no access, the rules in firebase/firestore.rules do. */
const CONFIG = {
  projectId: 'gigi-budget-7k3m',
  appId: '1:187345491507:web:04e2729b63630df68eb546',
  apiKey: 'AIzaSyAFqIDRSqnDkfhaMMQWXGiDLFcREM1n9G0',
  authDomain: 'gigi-budget-7k3m.firebaseapp.com',
};

const OFFLINE = ['unavailable', 'deadline-exceeded', 'auth/network-request-failed'];
const DENIED = ['permission-denied', 'unauthenticated'];
const CLOSED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

function toCloudError(e: unknown): CloudError {
  if (e instanceof CloudError) return e;
  const code = e instanceof FirebaseError ? e.code : '';
  const is = (codes: string[]) => codes.some((c) => code === c || code === `firestore/${c}`);
  if (is(OFFLINE) || !navigator.onLine) return new CloudError('offline', code);
  if (is(DENIED)) return new CloudError('denied', code);
  if (code === 'auth/popup-blocked') return new CloudError('blocked', code);
  return new CloudError('other', code || String(e));
}

async function guarded<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (e) {
    throw toCloudError(e);
  }
}

/** Google only deletes an account whose owner signed in lately (5 minutes): asked again a little before. */
const RECENT_MS = 4 * 60 * 1000;

const toAccount = (user: User): Account => ({ uid: user.uid, email: user.email ?? '' });

/** The online copy in Firestore, reached with a Google account. Loaded only when the sync is used. */
export async function createFirebaseCloud(): Promise<Cloud> {
  const app = initializeApp(CONFIG);
  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  const db = getFirestore(app);
  await auth.authStateReady();
  const copyOf = (uid: string) => doc(db, 'budgets', uid);

  return {
    async account() {
      return auth.currentUser ? toAccount(auth.currentUser) : undefined;
    },
    async signIn() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        return toAccount((await signInWithPopup(auth, provider)).user);
      } catch (e) {
        if (e instanceof FirebaseError && CLOSED.includes(e.code)) return undefined;
        throw toCloudError(e);
      }
    },
    signOut: () => guarded(() => signOut(auth)),
    async discard() {
      const user = auth.currentUser;
      if (!user) return;
      const { creationTime, lastSignInTime } = user.metadata;
      await guarded(() => (creationTime === lastSignInTime ? deleteUser(user) : signOut(auth)));
    },
    async deleteAccount() {
      const user = auth.currentUser;
      if (!user) throw new CloudError('denied');
      const signedInAt = Date.parse(user.metadata.lastSignInTime ?? '');
      // Before anything is deleted, and right after the tap (a browser only opens its window then).
      if (!(Date.now() - signedInAt < RECENT_MS)) {
        try {
          await reauthenticateWithPopup(user, new GoogleAuthProvider());
        } catch (e) {
          if (e instanceof FirebaseError && CLOSED.includes(e.code)) return false;
          throw toCloudError(e);
        }
      }
      await guarded(async () => {
        await deleteDoc(copyOf(user.uid));
        await deleteUser(user);
      });
      return true;
    },
    remote(uid) {
      const ref = copyOf(uid);
      return {
        read: () => guarded(async () => (await getDoc(ref)).data() as RemoteDocument | undefined),
        write: (next, expected) =>
          guarded(() =>
            runTransaction(db, async (transaction) => {
              const current = (await transaction.get(ref)).data() as RemoteDocument | undefined;
              if ((current?.revision ?? 0) !== expected) return false;
              transaction.set(ref, next);
              return true;
            }),
          ),
      };
    },
  };
}
