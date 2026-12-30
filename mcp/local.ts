import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { fictionalBudget } from '../src/demo/fiction';
import { FIREBASE_CONFIG } from '../src/sync/firebase-config';
import { createApp } from './app';
import { BASE_URL } from './config';
import { FirebaseAccounts } from './firestore-store';
import { MemoryStore } from './memory-store';
import { serve } from './node';

/**
 * `npm run mcp:local`: the same server on this computer, with a made-up budget. The sign-in with Google is the real
 * one, and any account is accepted; the online budgets are never read.
 */
const google = new FirebaseAccounts(
  getAuth(initializeApp({ projectId: FIREBASE_CONFIG.projectId })),
);
const store = new MemoryStore();
const emails = new Map<string, string>();
const allowed = new Set<string>();

const handler = createApp({
  store,
  accounts: {
    async verify(idToken) {
      const signIn = await google.verify(idToken);
      if (signIn) {
        emails.set(signIn.uid, signIn.email);
        allowed.add(signIn.email);
        store.budgets.set(signIn.uid, {
          text: JSON.stringify({ schemaVersion: 1, data: fictionalBudget() }),
          revision: 1,
          savedAt: new Date().toISOString(),
        });
      }
      return signIn;
    },
    email: async (uid) => emails.get(uid),
  },
  allowed,
  now: Date.now,
  fetch,
});

const FILES: Record<string, string> = {
  '/consent.js': 'text/javascript',
  '/consent.css': 'text/css',
  '/icon.svg': 'image/svg+xml',
};
createServer(async (req, res) => {
  const type = FILES[req.url ?? ''];
  if (!type) return serve(handler, req, res);
  res.writeHead(200, { 'content-type': type });
  res.end(await readFile(join(import.meta.dirname, '../public', req.url!)));
}).listen(new URL(BASE_URL).port, () => console.log(`MCP: ${BASE_URL}/mcp`));
