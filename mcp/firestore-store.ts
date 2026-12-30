import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import type { Auth } from 'firebase-admin/auth';
import type { RemoteDocument } from '../src/sync/types';
import type { Accounts, AuthCode, Grant, Store } from './store';

/**
 * Firestore, with the rights of the server. The security rules refuse these collections to everyone else. `deleteAt`
 * lets Firestore delete what expired by itself (firebase/firestore.indexes.json).
 */
export class FirestoreStore implements Store {
  constructor(private readonly db: Firestore) {}

  private code = (id: string) => this.db.collection('mcpCodes').doc(id);
  private grantOf = (id: string) => this.db.collection('mcpGrants').doc(id);

  async budget(uid: string) {
    return (await this.db.collection('budgets').doc(uid).get()).data() as
      RemoteDocument | undefined;
  }
  async addCode(id: string, code: AuthCode) {
    await this.code(id).create(withEnd(code));
  }
  async takeCode(id: string) {
    return this.db.runTransaction(async (transaction) => {
      const found = await transaction.get(this.code(id));
      if (found.exists) transaction.delete(found.ref);
      return found.data() as AuthCode | undefined;
    });
  }
  async addGrant(id: string, grant: Grant) {
    await this.grantOf(id).create(withEnd(grant));
  }
  async grant(id: string) {
    return (await this.grantOf(id).get()).data() as Grant | undefined;
  }
  async changeGrant(id: string, change: (grant: Grant) => Grant | 'delete' | 'keep') {
    await this.db.runTransaction(async (transaction) => {
      const found = await transaction.get(this.grantOf(id));
      if (!found.exists) return;
      const next = change(found.data() as Grant);
      if (next === 'delete') transaction.delete(found.ref);
      else if (next !== 'keep') transaction.set(found.ref, withEnd(next));
    });
  }
  async countRequest(uid: string, day: string, limit: number) {
    const ref = this.db.collection('mcpUsage').doc(uid);
    return this.db.runTransaction(async (transaction) => {
      const usage = (await transaction.get(ref)).data() as
        { day: string; count: number } | undefined;
      const count = usage?.day === day ? usage.count : 0;
      if (count >= limit) return false;
      transaction.set(ref, {
        day,
        count: count + 1,
        deleteAt: Timestamp.fromMillis(Date.now() + 2 * 24 * 60 * 60_000),
      });
      return true;
    });
  }
}

const withEnd = <T extends { expiresAt: number }>(value: T) => ({
  ...value,
  deleteAt: Timestamp.fromMillis(value.expiresAt),
});

export class FirebaseAccounts implements Accounts {
  constructor(private readonly auth: Auth) {}

  async verify(idToken: string) {
    try {
      const token = await this.auth.verifyIdToken(idToken);
      return {
        uid: token.uid,
        email: (token.email ?? '').toLowerCase(),
        verified: token.email_verified === true,
        provider: token.firebase.sign_in_provider,
        at: token.auth_time * 1000,
      };
    } catch {
      return undefined;
    }
  }
  async email(uid: string) {
    try {
      const user = await this.auth.getUser(uid);
      return user.disabled || !user.emailVerified ? undefined : user.email?.toLowerCase();
    } catch (e) {
      // Any other failure is a breakdown, not a deleted account: the assistant must not be told to sign in again.
      if ((e as { code?: string }).code === 'auth/user-not-found') return undefined;
      throw e;
    }
  }
}
