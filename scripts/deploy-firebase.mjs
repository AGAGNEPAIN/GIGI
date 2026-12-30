// Publishes the database rules and the Google sign-in of the sync.
// Needs GIGI_OWNER_EMAIL in .env.local (ignored by git) and a signed-in Firebase CLI (`npx firebase-tools login`).
// Usage: node scripts/deploy-firebase.mjs [firestore,auth]
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PROJECT = 'gigi-budget-7k3m';
const root = join(import.meta.dirname, '..');
const out = join(root, '.firebase');

process.loadEnvFile(join(root, '.env.local'));
const email = process.env.GIGI_OWNER_EMAIL?.trim().toLowerCase();
if (!email || !/^[^\s'"\\@]+@[^\s'"\\@]+$/.test(email))
  throw new Error('GIGI_OWNER_EMAIL is missing or not an e-mail address (.env.local)');

mkdirSync(out, { recursive: true });
const rules = readFileSync(join(root, 'firebase/firestore.rules'), 'utf8');
writeFileSync(join(out, 'firestore.rules'), rules.replaceAll("'OWNER_EMAIL'", `'${email}'`));
writeFileSync(
  join(out, 'firebase.json'),
  JSON.stringify(
    {
      firestore: {
        database: '(default)',
        location: 'europe-west9',
        rules: 'firestore.rules',
      },
      auth: {
        providers: {
          googleSignIn: {
            oAuthBrandDisplayName: 'GIGI',
            supportEmail: email,
            authorizedRedirectUris: [`https://${PROJECT}.firebaseapp.com/__/auth/handler`],
          },
        },
      },
    },
    null,
    2,
  ),
);

const only = process.argv[2] ?? 'firestore,auth';
const cli = process.env.FIREBASE_CLI ?? 'npx';
const args = ['deploy', '--only', only, '--project', PROJECT, '--non-interactive'];
const run = spawnSync(cli, cli === 'npx' ? ['-y', 'firebase-tools@16', ...args] : args, {
  cwd: out,
  stdio: 'inherit',
});
process.exit(run.status ?? 1);
