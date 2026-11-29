import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
  },
  webServer: {
    command: 'VITE_TEST_HOOKS=1 npm run build && npm run preview -- --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
  },
});
