import { defineConfig } from '@playwright/test';

/** Preview port; set PREVIEW_PORT so parallel worktrees do not collide. */
const port = Number(process.env.PREVIEW_PORT ?? 4173);

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
  },
  webServer: {
    command: `VITE_TEST_HOOKS=1 npm run build && npm run preview -- --strictPort --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
});
