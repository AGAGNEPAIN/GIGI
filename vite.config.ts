import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { serviceWorkerPlugin } from './sw-build';

export default defineConfig({
  plugins: [svelte(), serviceWorkerPlugin()],
  base: './',
  preview: {
    allowedHosts: ['.localhost', '.local', '.ngrok.io', ''],
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
