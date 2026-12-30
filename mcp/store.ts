import type { RemoteDocument } from '../src/sync/types';

/** What the user approved, waiting for the assistant to fetch it. */
export interface AuthCode {
  uid: string;
  clientId: string;
  redirectUri: string;
  /** PKCE: SHA-256 of the secret only the client that asked knows. */
  challenge: string;
  expiresAt: number;
}

/** A connection between an account and an assistant. Only hashes of its tokens are kept. */
export interface Grant {
  uid: string;
  clientId: string;
  access: { hash: string; expiresAt: number }[];
  refresh: string;
  /** The refresh token replaced by the current one, and when. */
  replaced?: { hash: string; at: number };
  expiresAt: number;
}

export interface Store {
  budget(uid: string): Promise<RemoteDocument | undefined>;
  addCode(id: string, code: AuthCode): Promise<void>;
  /** Reads a code and deletes it at once: it works a single time. */
  takeCode(id: string): Promise<AuthCode | undefined>;
  addGrant(id: string, grant: Grant): Promise<void>;
  grant(id: string): Promise<Grant | undefined>;
  /** Replaces a grant by what `change` makes of it, without interference; `delete` ends the connection. */
  changeGrant(id: string, change: (grant: Grant) => Grant | 'delete' | 'keep'): Promise<void>;
  /** Counts one more request of this account on `day`. False once `limit` is reached. */
  countRequest(uid: string, day: string, limit: number): Promise<boolean>;
}

/** Who a Google sign-in is from. */
export interface SignIn {
  uid: string;
  email: string;
  verified: boolean;
  provider: string;
  at: number;
}

export interface Accounts {
  /** Undefined when the proof is not valid. */
  verify(idToken: string): Promise<SignIn | undefined>;
  /** The address of an account that still exists and is not blocked. */
  email(uid: string): Promise<string | undefined>;
}
