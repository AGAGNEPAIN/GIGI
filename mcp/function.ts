import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/https';
import { createApp } from './app';
import { FirebaseAccounts, FirestoreStore } from './firestore-store';
import { serve } from './node';

/** The Cloud Function. The limits keep a mistake, or someone insisting, from costing much. */

const firebase = initializeApp();
const handler = createApp({
  store: new FirestoreStore(getFirestore(firebase)),
  accounts: new FirebaseAccounts(getAuth(firebase)),
  allowed: new Set(
    (process.env['GIGI_ALLOWED_EMAILS'] ?? '')
      .split(',')
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean),
  ),
  now: Date.now,
  fetch,
});

export const mcp = onRequest(
  {
    region: 'europe-west9',
    invoker: 'public',
    minInstances: 0,
    maxInstances: 2,
    concurrency: 20,
    cpu: 1,
    memory: '256MiB',
    timeoutSeconds: 30,
  },
  (req, res) => serve(handler, req, res),
);
