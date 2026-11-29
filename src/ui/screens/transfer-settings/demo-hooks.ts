/**
 * Test hooks of the import and restore screens (`?demo=...`). In a production build the literal check below is
 * false at build time, so the sample files are never loaded (nor shipped as reachable code).
 */
export async function loadDemoFiles(): Promise<typeof import('./demo-files') | undefined> {
  if (import.meta.env.VITE_TEST_HOOKS !== '1') return undefined;
  return import('./demo-files');
}

/** The `?demo=` value of the address, only in a test build. */
export function demoParam(query: Record<string, string>): string | undefined {
  if (import.meta.env.VITE_TEST_HOOKS !== '1') return undefined;
  return query.demo || undefined;
}
