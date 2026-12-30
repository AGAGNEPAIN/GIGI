import { CloudError, type Account, type Cloud, type RemoteDocument } from './types';

const ACCOUNT: Account = { uid: 'demo', email: 'camille@example.com' };
/** The account chosen when this key is set. */
const OTHER: Account = { uid: 'other', email: 'alex@example.com' };
const OTHER_KEY = 'fake-cloud:other';
const DOCUMENT_KEY = 'fake-cloud:document';
const SESSION_KEY = 'fake-cloud:session';
/** Set to an error kind ("offline", "denied") to make every exchange fail. */
const FAILURE_KEY = 'fake-cloud:failure';

/** An online copy kept in localStorage, for the end-to-end tests. */
export async function createFakeCloud(): Promise<Cloud> {
  const check = (): void => {
    const failure = localStorage.getItem(FAILURE_KEY);
    if (failure) throw new CloudError(failure as 'offline');
  };
  const keyOf = (uid: string) => (uid === OTHER.uid ? `${DOCUMENT_KEY}:other` : DOCUMENT_KEY);
  const signedIn = () => (localStorage.getItem(SESSION_KEY) === OTHER.uid ? OTHER : ACCOUNT);
  const read = (uid: string): RemoteDocument | undefined => {
    const raw = localStorage.getItem(keyOf(uid));
    return raw === null ? undefined : (JSON.parse(raw) as RemoteDocument);
  };
  return {
    account: async () => (localStorage.getItem(SESSION_KEY) ? signedIn() : undefined),
    async signIn() {
      const account = localStorage.getItem(OTHER_KEY) ? OTHER : ACCOUNT;
      localStorage.setItem(SESSION_KEY, account.uid);
      return account;
    },
    signOut: async () => localStorage.removeItem(SESSION_KEY),
    discard: async () => localStorage.removeItem(SESSION_KEY),
    async deleteAccount() {
      check();
      localStorage.removeItem(keyOf(signedIn().uid));
      localStorage.removeItem(SESSION_KEY);
      return true;
    },
    remote: (uid) => ({
      async read() {
        check();
        return read(uid);
      },
      async write(next, expected) {
        check();
        if ((read(uid)?.revision ?? 0) !== expected) return false;
        localStorage.setItem(keyOf(uid), JSON.stringify(next));
        return true;
      },
    }),
  };
}
