/** The copy of the budget kept online. `text` is the stored document (schema version and data) as JSON. */
export interface RemoteDocument {
  text: string;
  /** Goes up by one at every save. */
  revision: number;
  /** When it was saved (ISO date and time). */
  savedAt: string;
}

/** The online copy of one account. */
export interface RemoteBudget {
  read(): Promise<RemoteDocument | undefined>;
  /** Saves only if the online copy is still at `expected` (0: there is none). False when it changed meanwhile. */
  write(next: RemoteDocument, expected: number): Promise<boolean>;
}

export interface Account {
  uid: string;
  email: string;
}

/** Sign-in and storage of the online copy. */
export interface Cloud {
  /** The account already signed in on this device, if any. */
  account(): Promise<Account | undefined>;
  /** Asks for a Google account. Undefined when the user closed the window. */
  signIn(): Promise<Account | undefined>;
  signOut(): Promise<void>;
  /** Forgets an account that was refused, when this very sign-in created it. */
  discard(): Promise<void>;
  /** Deletes the online copy and the account. False when the user gave up confirming who they are. */
  deleteAccount(): Promise<boolean>;
  remote(uid: string): RemoteBudget;
}

export type CloudErrorKind = 'offline' | 'denied' | 'blocked' | 'other';

export class CloudError extends Error {
  constructor(
    readonly kind: CloudErrorKind,
    message = kind as string,
  ) {
    super(message);
  }
}

/** What this device remembers of the last exchange. Its presence means the sync is on. */
export interface SyncRecord extends Account {
  /** Revision and date of the online copy last seen; 0 before the first exchange. */
  revision: number;
  savedAt?: string;
  /** Stored text of the budget at that time: a different text now means changes made on this device. */
  text?: string;
}
