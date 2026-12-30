// Publishes the database rules and the Google sign-in of the sync; on demand, the MCP server (docs/MCP.md).
// Needs in .env.local (ignored by git) GIGI_OWNER_EMAIL, the contact shown by Google, and GIGI_ALLOWED_EMAILS, the
// accounts that may use the sync, separated by commas. Also needs a signed-in Firebase CLI (`npx firebase-tools login`).
// Usage: node scripts/deploy-firebase.mjs [firestore,auth | mcp]
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PROJECT = 'gigi-budget-7k3m';
const root = join(import.meta.dirname, '..');
const out = join(root, '.firebase');

process.loadEnvFile(join(root, '.env.local'));
/** The addresses of a variable. They end up inside the rules: anything that is not a plain address stops here. */
function addresses(name) {
  const list = (process.env[name] ?? '').split(',').map((a) => a.trim().toLowerCase());
  if (!list.every((a) => /^[^\s'"\\@,]+@[^\s'"\\@,]+$/.test(a)))
    throw new Error(
      `${name} is missing or holds something else than e-mail addresses (.env.local)`,
    );
  return list;
}
const [email] = addresses('GIGI_OWNER_EMAIL');
const allowed = addresses('GIGI_ALLOWED_EMAILS');
const mcp = process.argv[2] === 'mcp';

mkdirSync(out, { recursive: true });
const rules = readFileSync(join(root, 'firebase/firestore.rules'), 'utf8');
writeFileSync(
  join(out, 'firestore.rules'),
  rules.replace("'ALLOWED_EMAILS'", allowed.map((a) => `'${a}'`).join(', ')),
);
writeFileSync(
  join(out, 'firebase.json'),
  JSON.stringify(
    {
      firestore: {
        database: '(default)',
        location: 'europe-west9',
        rules: 'firestore.rules',
        ...(mcp ? { indexes: 'firestore.indexes.json' } : {}),
      },
      ...(mcp
        ? {
            functions: [{ source: 'functions', codebase: 'mcp', runtime: 'nodejs24' }],
            hosting: {
              public: 'public',
              // Everything that is not a file of the approval page goes to the server.
              rewrites: [{ source: '**', function: { functionId: 'mcp', region: 'europe-west9' } }],
            },
          }
        : {}),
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

if (mcp) {
  copyFileSync(join(root, 'firebase/firestore.indexes.json'), join(out, 'firestore.indexes.json'));
  for (const [command, args] of [
    [process.execPath, [join(root, 'scripts/build-mcp.mjs')]],
    // The Firebase CLI loads the function on this computer before it sends it.
    [
      'npm',
      ['install', '--omit=dev', '--no-audit', '--no-fund', '--prefix', join(out, 'functions')],
    ],
  ])
    if (spawnSync(command, args, { cwd: root, stdio: 'inherit' }).status !== 0) process.exit(1);
  writeFileSync(join(out, 'functions/.env'), `GIGI_ALLOWED_EMAILS=${allowed.join(',')}\n`);
}

const only = mcp ? 'firestore,functions:mcp,hosting' : (process.argv[2] ?? 'firestore,auth');
const cli = process.env.FIREBASE_CLI ?? 'npx';
const args = ['deploy', '--only', only, '--project', PROJECT, '--non-interactive'];
const run = spawnSync(cli, cli === 'npx' ? ['-y', 'firebase-tools@16', ...args] : args, {
  cwd: out,
  stdio: 'inherit',
});
process.exit(run.status ?? 1);
