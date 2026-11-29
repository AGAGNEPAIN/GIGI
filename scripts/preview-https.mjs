// Serves dist/ over HTTPS on the local network, to test the installable app on a real phone (iOS needs HTTPS).
// Certificate: HTTPS_CERT and HTTPS_KEY (paths to PEM files, e.g. made with mkcert). Port: PREVIEW_PORT (default 4173).
// See docs/PWA.md. Run `npm run build` first.
import { readFileSync } from 'node:fs';
import { preview } from 'vite';

const cert = process.env.HTTPS_CERT;
const key = process.env.HTTPS_KEY;
if (!cert || !key) {
  console.error(
    'Set HTTPS_CERT and HTTPS_KEY to the paths of the certificate and key (PEM files).',
  );
  process.exit(1);
}

const server = await preview({
  preview: {
    host: true,
    port: Number(process.env.PREVIEW_PORT ?? 4173),
    strictPort: true,
    https: { cert: readFileSync(cert), key: readFileSync(key) },
  },
});
server.printUrls();
