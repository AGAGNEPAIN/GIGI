import { defineConfig } from '@playwright/test';

/**
 * Same as the project's playwright.config.ts but on its own port, so this group's tests can run while another
 * worktree holds port 4173:
 *   npx playwright test -c tests/e2e/home-checkpoint-simulate/playwright.local.config.ts
 * The tests live in tests/e2e (the navigation test included); pass a path or `-g` to narrow the run.
 */
// A port derived from the folder name, so worktrees running side by side do not collide.
const folderHash = [...process.cwd()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2000, 7);
const port = Number(process.env.GIGI_E2E_PORT ?? 4500 + folderHash);

export default defineConfig({
  testDir: '..',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
  },
  webServer: {
    command: `VITE_TEST_HOOKS=1 npm run build && npm run preview -- --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
});
