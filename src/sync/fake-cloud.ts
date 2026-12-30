import { CloudError, type Account, type Cloud, type RemoteDocument } from './types';

const ACCOUNT: Account = { uid: 'demo', email: 'camille@example.com' };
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
  const read = (): RemoteDocument | undefined => {
    const raw = localStorage.getItem(DOCUMENT_KEY);
    return raw === null ? undefined : (JSON.parse(raw) as RemoteDocument);
  };
  return {
    account: async () => (localStorage.getItem(SESSION_KEY) ? ACCOUNT : undefined),
    async signIn() {
      localStorage.setItem(SESSION_KEY, '1');
      return ACCOUNT;
    },
    signOut: async () => localStorage.removeItem(SESSION_KEY),
    discard: async () => localStorage.removeItem(SESSION_KEY),
    async deleteAccount() {
      check();
      localStorage.removeItem(DOCUMENT_KEY);
      localStorage.removeItem(SESSION_KEY);
      return true;
    },
    remote: () => ({
      async read() {
        check();
        return read();
      },
      async write(next, expected) {
        check();
        if ((read()?.revision ?? 0) !== expected) return false;
        localStorage.setItem(DOCUMENT_KEY, JSON.stringify(next));
        return true;
      },
    }),
  };
}
