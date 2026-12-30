// Builds the MCP server into .firebase/ (ignored by git): functions/ (the server) and public/ (the approval page).
// Usage: node scripts/build-mcp.mjs [local]   local: the trial server of mcp/local.ts, instead of the Cloud Function.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';

const root = join(import.meta.dirname, '..');
const out = join(root, '.firebase');
const entry = process.argv[2] === 'local' ? 'local' : 'function';
const packages = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages;
// Installed next to the function rather than bundled: they load files of their own.
const external = ['firebase-admin', 'firebase-functions'];

const common = { root, configFile: false, publicDir: false, logLevel: 'warn' };
await build({
  ...common,
  ssr: { noExternal: true, external },
  build: {
    ssr: join(root, `mcp/${entry}.ts`),
    outDir: join(out, 'functions'),
    emptyOutDir: false,
    target: 'node24',
    rolldownOptions: { output: { entryFileNames: entry === 'local' ? 'local.js' : 'index.js' } },
  },
});
writeFileSync(
  join(out, 'functions/package.json'),
  JSON.stringify(
    {
      name: 'gigi-mcp',
      private: true,
      type: 'module',
      main: 'index.js',
      engines: { node: '24' },
      dependencies: Object.fromEntries(
        external.map((name) => [name, packages[`node_modules/${name}`].version]),
      ),
    },
    null,
    2,
  ),
);

const page = join(out, 'public');
rmSync(page, { recursive: true, force: true });
mkdirSync(page, { recursive: true });
await build({
  ...common,
  build: {
    outDir: page,
    emptyOutDir: false,
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      input: join(root, 'mcp/consent/consent.ts'),
      output: { entryFileNames: 'consent.js', format: 'es' },
    },
  },
});
copyFileSync(join(root, 'mcp/consent/consent.css'), join(page, 'consent.css'));
copyFileSync(join(root, 'public/icon.svg'), join(page, 'icon.svg'));
